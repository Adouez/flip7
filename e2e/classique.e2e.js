import assert from "node:assert/strict";
import { test } from "node:test";
import { openApp } from "./pilote.js";

const card = (numbers, modifiers = []) => ({ numbers, modifiers });
const BUST = { bust: true };

test("partie classique, de l'accueil à la revanche, puis hors ligne", { timeout: 60000 }, async (t) => {
  const page = await openApp(t, { beforeLoad: "navigator.share = async ({ text }) => { window.partage = text; }" });
  const { tap, primary, text, texts, evaluate } = page;
  const total = () => text(".sheet-total");
  const detail = () => text(".sheet-detail");

  for (const name of ["Léa", "Antoine", "Maximilien-Jean", "<b>Zoé</b>"]) await page.addPlayer(name);
  await page.addPlayer("léa");
  assert.match(await text("#name-error"), /déjà/);
  assert.equal(await evaluate("document.querySelectorAll('.names b').length"), 0);
  await tap("Retirer <b>Zoé</b>");
  await page.addPlayer("Zoé");
  await page.shot("1-accueil");

  await primary();
  await primary();
  assert.equal(await text("#sheet-name"), "Antoine");
  await tap(3, 11, 5, 7, 10, "×2", "+10");
  assert.equal(await total(), "82");
  await page.shot("2-saisie");
  await primary();
  assert.equal(await text("#sheet-name"), "Maximilien-Jean");
  await tap("×2");
  assert.match(await detail(), /déjà chez Antoine/);
  await tap("Sauté");
  await page.shot("3-saute");
  await primary();
  await tap(0, 1, 2, 3, 4, 5, 6);
  assert.equal(await total(), "36");
  await page.shot("4-flip7");
  await tap(8);
  assert.equal(await total(), "36");
  await primary();
  assert.equal(await text("#sheet-name"), "Léa");
  await tap(7, 8, 9, 10, 11, 12, 6);
  assert.match(await detail(), /Zoé a déjà fait Flip 7/);
  await primary();
  assert.equal(await evaluate("document.getElementById('sheet').open"), false);
  assert.doesNotMatch(await text("#app"), /null|undefined/);
  await primary();
  assert.equal(await text("h1"), "Manche 2");

  // Rechargement en cours de manche.
  await primary();
  await tap(12);
  await primary();
  await tap("Fermer sans valider");
  await page.load();
  assert.equal(await text("h1"), "Manche 2");
  await page.shot("5-table");

  // Correction d'une manche passée.
  await tap("Manches");
  await evaluate("document.querySelectorAll('.cell')[2].click()");
  await tap(12, 11);
  await primary();
  assert.deepEqual(await texts("tfoot td"), ["57", "82", "23", "36"]);
  await tap("Fermer");

  // Égalité à 200, manche de plus, fin.
  const round = [card([12, 11, 10, 9, 8]), card([12, 11, 10, 9, 8]), BUST, card([12, 3])];
  await evaluate(`(() => {
    const state = JSON.parse(localStorage.flip7);
    state.game.rounds = Array(4).fill(${JSON.stringify(round)});
    state.game.current = ${JSON.stringify([BUST, BUST, BUST, BUST])};
    localStorage.flip7 = JSON.stringify(state);
  })()`);
  await page.load();
  await primary();
  assert.match(await text(".note"), /Égalité à 200 entre Léa et Antoine/);
  await primary();
  for (let i = 0; i < 4; i++) {
    await tap(await text("#sheet-name") === "Antoine" ? 5 : "Sauté");
    await primary();
  }
  await primary();
  assert.equal(await text(".winner"), "Antoine gagne");
  await page.shot("6-fin");

  // Texte partagé.
  await tap("Partager le résultat");
  assert.equal(await evaluate("window.partage"),
    "Belle manche ! Antoine gagne en 6 manches.\n1. Antoine : 205 points\n2. Léa : 200 points\n3. Zoé : 60 points\n4. Maximilien-Jean : 0 point");

  // Petit écran.
  await page.size(320, 568);
  const overflow = (target) => evaluate(`${target}.scrollWidth - innerWidth`);
  assert.equal(await overflow("document.documentElement"), 0);
  await tap("Revanche");
  await primary();
  assert.equal(await overflow("document.getElementById('sheet')"), 0);
  await tap("Fermer sans valider", "Quitter");
  assert.equal(await overflow("document.documentElement"), 0);
  assert.equal((await texts(".names li")).length, 4);
  await page.shot("7-accueil-320");
  assert.deepEqual(page.errors, []);

  // Serveur coupé : le service worker prend le relais, page de confidentialité comprise.
  await evaluate("navigator.serviceWorker.ready.then(() => true)");
  page.stopServer();
  await page.load();
  assert.match(await text("h1"), /Belle\s+manche/);
  assert.equal(await evaluate("fetch('confidentialite.html').then((r) => r.ok)"), true);
});
