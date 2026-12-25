// Pilote une page par le protocole DevTools : Chrome sans interface, ou la WebView de l'application Android.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { tmpdir } from "node:os";

const ROOT = new URL("..", import.meta.url).pathname;
const CHROME = process.env.CHROME
  ?? (process.platform === "darwin" ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" : "google-chrome");
const TYPES = {
  ".html": "text/html", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml",
  ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json",
};

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function until(probe, what, ms = 15000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const value = await probe();
    if (value) return value;
    await sleep(50);
  }
  throw new Error(`Délai dépassé : ${what}`);
}

export async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const errors = [];
  const send = (method, params = {}) => new Promise((resolve) => {
    pending.set(++id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) pending.get(message.id)(message);
    else if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description);
    else if (message.method === "Log.entryAdded" && message.params.entry.level === "error") errors.push(message.params.entry.text);
    else if (message.method === "Page.javascriptDialogOpening") send("Page.handleJavaScriptDialog", { accept: true });
  };
  for (const domain of ["Page", "Runtime", "Log"]) await send(`${domain}.enable`);

  const evaluate = async (expression) => {
    const { error, result } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (error) throw new Error(error.message);
    if (result.exceptionDetails) throw new Error(`${expression} : ${result.exceptionDetails.exception.description}`);
    return result.result.value;
  };
  const top = "([...document.querySelectorAll('dialog[open]')].at(-1) ?? document.querySelector('#app'))";
  const page = {
    send, errors, evaluate,
    close: () => socket.close(),
    text: (selector) => evaluate(`document.querySelector(${JSON.stringify(selector)}).innerText`),
    texts: (selector) => evaluate(`[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.innerText)`),
    primary: () => evaluate(`${top}.querySelector('.primary').click()`),
    // Clic par étiquette accessible, sinon par texte exact, dans la couche du dessus.
    async tap(...labels) {
      for (const label of labels.map(String)) {
        await evaluate(`(() => {
          const buttons = [...${top}.querySelectorAll('button')];
          const button = buttons.find((b) => b.getAttribute('aria-label') === ${JSON.stringify(label)})
            ?? buttons.find((b) => b.textContent === ${JSON.stringify(label)});
          if (!button) throw new Error('bouton introuvable : ' + ${JSON.stringify(label)});
          button.click();
        })()`);
      }
    },
    addPlayer: (name) => evaluate(`document.getElementById('name').value = ${JSON.stringify(name)}; document.querySelector('.add').requestSubmit()`),
    ready: () => until(
      () => evaluate("Boolean(document.querySelector('#app')?.childElementCount)").catch(() => false), "application affichée"),
    size: (width, height) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 2, mobile: true }),
    async shot(name) {
      if (!process.env.CAPTURES) return;
      await evaluate("document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 250)))");
      const { result } = await send("Page.captureScreenshot");
      mkdirSync(process.env.CAPTURES, { recursive: true });
      writeFileSync(join(process.env.CAPTURES, `${name}.png`), Buffer.from(result.data, "base64"));
    },
  };
  return page;
}

export async function openApp(t, { beforeLoad } = {}) {
  const server = createServer((request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    const file = path === "/" ? "/index.html" : path;
    try {
      response.setHeader("content-type", TYPES[extname(file)]);
      response.end(readFileSync(join(ROOT, file)));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const profile = mkdtempSync(join(tmpdir(), "belle-manche-"));
  const chrome = spawn(CHROME, ["--headless", "--remote-debugging-port=0", "--hide-scrollbars", `--user-data-dir=${profile}`, "about:blank"], { stdio: "ignore" });
  t.after(async () => {
    server.closeAllConnections();
    server.close();
    const gone = new Promise((resolve) => chrome.on("exit", resolve));
    chrome.kill();
    await gone;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  });

  const port = await until(() => {
    try { return readFileSync(join(profile, "DevToolsActivePort"), "utf8").split("\n")[0]; } catch { return null; }
  }, "démarrage de Chrome");
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const page = await connect(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  await page.size(390, 844);
  if (beforeLoad) await page.send("Page.addScriptToEvaluateOnNewDocument", { source: beforeLoad });

  const url = `http://127.0.0.1:${server.address().port}/`;
  page.load = async () => {
    await page.evaluate("window.ancienne = true");
    await page.send("Page.navigate", { url });
    await until(() => page.evaluate("!window.ancienne").catch(() => false), "nouvelle page");
    await page.ready();
  };
  page.stopServer = () => { server.closeAllConnections(); server.close(); };
  await page.load();
  return page;
}
