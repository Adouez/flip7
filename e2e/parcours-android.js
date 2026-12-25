// Joue une manche dans l'application installée sur un émulateur ou un téléphone branché (adb), puis la tue et la relance.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { connect, sleep, until } from "./pilote.js";

const APP = "io.github.adouez.bellemanche";
const APK = "android/app/build/outputs/apk/debug/app-debug.apk";
const adb = (...args) => execFileSync("adb", args, { maxBuffer: 64 * 1024 * 1024 });
const shell = (...args) => adb("shell", ...args).toString().trim();
const pid = () => { try { return shell("pidof", APP); } catch { return ""; } };

// Contraste entre l'heure, en haut à gauche, et son fond. La WebView décode la capture.
const clockContrast = (page, png) => page.evaluate(`(async () => {
  const bytes = Uint8Array.from(atob("${png.toString("base64")}"), (c) => c.charCodeAt(0));
  const image = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
  const [x, y, w, h] = [0.02, 0.012, 0.13, 0.03].map((part, i) => Math.round(part * (i % 2 ? image.height : image.width)));
  const context = new OffscreenCanvas(w, h).getContext("2d");
  context.drawImage(image, -x, -y);
  const { data } = context.getImageData(0, 0, w, h);
  const linear = (v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const lights = [];
  for (let i = 0; i < data.length; i += 4) lights.push(0.2126 * linear(data[i]) + 0.7152 * linear(data[i + 1]) + 0.0722 * linear(data[i + 2]));
  lights.sort((a, b) => a - b);
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const ground = lights[lights.length >> 1];
  return Math.max(ratio(ground, lights[0]), ratio(ground, lights.at(-1)));
})()`);

async function capture(page, name) {
  mkdirSync("captures", { recursive: true });
  let contrast;
  const readable = async () => {
    const png = adb("exec-out", "screencap", "-p");
    writeFileSync(`captures/${name}.png`, png);
    contrast = await clockContrast(page, png);
    return contrast >= 3;
  };
  // Au démarrage de l'émulateur, une pastille de charge cache l'heure un moment (API 37).
  await until(readable, "heure lisible", 60000).catch((error) => { throw new Error(`${name} : ${error.message}, contraste ${contrast}`); });
  console.log(`${name} : contraste de l'heure ${contrast.toFixed(1)}`);
}

async function launch() {
  shell("am", "start", "-W", "-n", `${APP}/.MainActivity`);
  const id = await until(pid, "processus de l'application", 30000);
  adb("forward", "tcp:9222", `localabstract:webview_devtools_remote_${id}`);
  const target = await until(async () => {
    try {
      const targets = await (await fetch("http://127.0.0.1:9222/json")).json();
      return targets.find((entry) => entry.type === "page" && entry.url.includes("localhost"));
    } catch { return null; }
  }, "WebView de l'application", 30000);
  const page = await connect(target.webSocketDebuggerUrl);
  await page.ready();
  return page;
}

adb("install", "-r", APK);
shell("pm", "clear", APP);
let page = await launch();
console.log("WebView :", await page.evaluate("navigator.userAgent.match(/Chrome\\/[\\d.]+/)[0]"));
assert.equal(await page.evaluate("Capacitor.isNativePlatform()"), true);
await page.addPlayer("Léa");
await page.addPlayer("Zoé");
await page.evaluate("document.activeElement.blur()");
await sleep(1500);
await capture(page, "1-accueil");
await page.primary();
await page.primary();
await page.tap(3, 11, 5, 7, 10, "×2", "+10");
assert.equal(await page.text(".sheet-total"), "82");
const inset = await page.evaluate("parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--inset-top'))");
const { style } = await page.evaluate("Capacitor.Plugins.SystemBars.getStyle({})");
console.log("Marge de la barre d'état :", inset, "; style :", style);
assert.equal(style, inset > 0 ? "DARK" : "LIGHT");
await sleep(500);
await capture(page, "2-saisie");
assert.match(shell("dumpsys", "window"), /KEEP_SCREEN_ON/);
await page.primary();

// Bouton retour d'Android : ferme la saisie de Léa sans quitter.
assert.equal(await page.text("#sheet-name"), "Léa");
shell("input", "keyevent", "KEYCODE_BACK");
await until(() => page.evaluate("!document.getElementById('sheet').open"), "saisie fermée par le bouton retour");
await page.primary();
await page.tap(0, 1, 2, 3, 4, 5, 6);
await page.primary();
await page.primary();
assert.deepEqual(await page.texts(".row-total"), ["36", "82"]);
await sleep(500);
await capture(page, "3-table");
assert.equal(await page.evaluate("localStorage.length"), 0);
assert.deepEqual(page.errors, []);
page.close();

shell("am", "force-stop", APP);
await until(() => !pid(), "arrêt de l'application");
page = await launch();
assert.deepEqual(await page.texts(".row-total"), ["36", "82"]);
assert.equal(await page.text("h1"), "Manche 2");

shell("input", "keyevent", "KEYCODE_BACK");
await until(() => !shell("dumpsys", "activity", "activities").match(/ResumedActivity.*bellemanche/), "application en arrière-plan");
page.close();
console.log("Parcours Android réussi.");
process.exit(0);
