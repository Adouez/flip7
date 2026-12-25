import assert from "node:assert/strict";
import { test } from "node:test";
import { openApp } from "./pilote.js";

// Imite ce que Capacitor injecte ; `parcours-android.js` vérifie la vraie enveloppe dans un émulateur.
const CAPACITOR = `
  window.appels = [];
  const note = (name) => async (options) => { appels.push(options ? name + ' ' + Object.values(options)[0] : name); };
  window.Capacitor = {
    isNativePlatform: () => true,
    Plugins: {
      Preferences: {
        get: async ({ key }) => { await new Promise((r) => setTimeout(r, 100)); return { value: sessionStorage.getItem('natif-' + key) }; },
        set: async ({ key, value }) => sessionStorage.setItem('natif-' + key, value),
      },
      KeepAwake: { keepAwake: note('éveil'), allowSleep: note('veille') },
      Haptics: { impact: note('vibration') },
      SystemBars: { setStyle: note('barres') },
      Share: { share: async () => { throw new Error('Share canceled'); } },
      App: { addListener: async (name, listener) => { window.retour = listener; }, minimizeApp: note('sortie') },
    },
  };`;

// Android récent : l'application s'étend sous la barre d'état.
const UNDER_BARS = `
  addEventListener('DOMContentLoaded', () => document.documentElement.style.setProperty('--inset-top', '48px'));`;

test("application native, sous une WebView ancienne : heure toujours foncée", { timeout: 60000 }, async (t) => {
  const page = await openApp(t, { beforeLoad: CAPACITOR });
  await page.addPlayer("Léa");
  await page.addPlayer("Zoé");
  await page.primary();
  await page.primary();
  assert.equal(await page.evaluate("appels.at(-1)"), "barres LIGHT");
  assert.equal(await page.evaluate("appels.includes('barres DARK')"), false);
});

test("application native : stockage, bouton retour, barres système", { timeout: 60000 }, async (t) => {
  const page = await openApp(t, { beforeLoad: CAPACITOR + UNDER_BARS });
  const { tap, primary, text, evaluate } = page;
  const last = () => evaluate("appels.at(-1)");
  const open = (id) => evaluate(`document.getElementById('${id}').open`);

  await page.addPlayer("Léa");
  await page.addPlayer("Zoé");
  await primary();
  assert.ok(await evaluate("appels.includes('éveil')"));
  await primary();
  assert.equal(await last(), "barres DARK");
  await tap(0, 1, 2, 3, 4, 5, 6);
  assert.equal(await last(), "barres LIGHT");
  await primary();
  assert.ok(await evaluate("appels.includes('vibration LIGHT')"));
  await evaluate("retour()");
  assert.equal(await open("sheet"), false);
  await primary();
  await tap("Sauté");
  await primary();
  await primary();
  assert.equal(await evaluate("localStorage.length"), 0);

  await page.load();
  assert.equal(await text("h1"), "Manche 2");
  // Retour : la correction, puis la liste des manches, puis l'application.
  await tap("Manches");
  await evaluate("document.querySelector('.cell').click()");
  await evaluate("retour()");
  assert.deepEqual([await open("sheet"), await open("history")], [false, true]);
  await evaluate("retour()");
  assert.equal(await open("history"), false);
  await evaluate("retour()");
  assert.equal(await last(), "sortie");
  assert.equal((await evaluate("navigator.serviceWorker.getRegistrations().then((r) => r.length)")), 0);

  await tap("Quitter");
  assert.equal(await text(".names"), "Léa\n×\nZoé\n↑\n×");
  assert.ok(await evaluate("appels.includes('veille')"));
  assert.deepEqual(page.errors, []);
});
