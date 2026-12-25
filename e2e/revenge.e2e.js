import assert from "node:assert/strict";
import { test } from "node:test";
import { openApp } from "./pilote.js";

test("mode Revenge, et reprise d'une partie enregistrée avant lui", { timeout: 60000 }, async (t) => {
  const page = await openApp(t);
  const { tap, primary, text, texts, evaluate } = page;
  const total = () => text(".sheet-total");
  const detail = () => text(".sheet-detail");
  const checked = () => evaluate("document.getElementById('revenge').getAttribute('aria-checked')");
  const card = (numbers, modifiers = []) => ({ numbers, modifiers });

  // Sans champ `revenge`, la partie reste classique : 0 + 12 = 12.
  const players = ["Léa", "Antoine", "Zoé"];
  const old = { names: players, game: { players, firstDealer: 0, rounds: [[card([0, 12]), card([5], ["+4"]), card([3])]], current: [null, null, null] } };
  await evaluate(`localStorage.flip7 = ${JSON.stringify(JSON.stringify(old))}`);
  await page.load();
  assert.deepEqual(await texts(".row-total"), ["12", "9", "3"]);
  await primary();
  assert.equal(await evaluate("document.querySelectorAll('#sheet .card').length"), 20);
  await tap("Fermer sans valider", "Quitter");

  assert.equal(await checked(), "false");
  await evaluate("document.getElementById('revenge').click()");
  assert.equal(await checked(), "true");
  await page.load();
  assert.equal(await checked(), "true");
  await primary();
  assert.match(await text("h1"), /Manche 1\s+Revenge/);
  await primary();
  await tap(12, 9, "÷2", "−6");
  assert.equal(await total(), "4");
  assert.equal(await detail(), "21 ÷ 2 − 6");
  await tap("−10");
  assert.equal(await total(), "0");
  await tap("−10", 0);
  assert.match(await detail(), /Zéro annule tout/);
  await tap(0, 13, "13 chanceux");
  assert.equal(await total(), "17");
  await page.shot("8-revenge");
  await primary();
  await tap("13 chanceux");
  assert.equal(await detail(), "Le 13 chanceux est déjà chez Antoine.");
  await tap(0, 1, 2, 3, 4, 5, 13);
  assert.equal(await total(), "43");
  await primary();
  await tap("Sauté");
  await primary();
  await primary();
  assert.deepEqual(await texts(".row-total"), ["0", "17", "43"]);

  await page.size(320, 568);
  await primary();
  assert.equal(await evaluate("document.getElementById('sheet').scrollWidth - innerWidth"), 0);
  assert.deepEqual(await evaluate("[...document.querySelectorAll('#sheet .card')].filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent)"), []);
  assert.deepEqual(page.errors, []);
});
