import assert from "node:assert/strict";
import { test } from "node:test";
import { copies, deck, holders, LUCKY, outcome, ranks, score, totals } from "./score.js";

const hand = (numbers, modifiers = []) => ({ numbers, modifiers });
const BUST = { bust: true };

test("exemples du livret, p. 10", () => {
  assert.equal(score(hand([3, 11, 5, 7, 10])), 36);
  assert.equal(score(hand([3, 11, 5, 7, 10], ["x2"])), 72);
  assert.equal(score(hand([3, 11, 5, 7, 10], ["+10"])), 46);
  assert.equal(score(hand([3, 11, 5, 7, 10, 9, 4])), 64);
});

test("×2 ne double ni les +N ni le bonus Flip 7", () => {
  assert.equal(score(hand([3, 11, 5, 7, 10], ["+10", "x2"])), 82);
  assert.equal(score(hand([3, 11, 5, 7, 10, 9, 4], ["x2", "+4"])), 49 * 2 + 4 + 15);
});

test("modificateurs sans carte Numéro", () => {
  assert.equal(score(hand([], ["+4", "+6"])), 10);
  assert.equal(score(hand([], ["x2"])), 0);
});

test("le 0 compte pour le Flip 7", () => {
  assert.equal(score(hand([0, 1, 2, 3, 4, 5, 6])), 21 + 15);
});

test("un joueur qui saute marque 0", () => {
  assert.equal(score(BUST), 0);
});

test("la partie finit à 200, sauf égalité en tête", () => {
  assert.equal(outcome([199, 150]).over, false);
  assert.deepEqual(outcome([205, 212, 90]), { best: 212, leaders: [1], over: true, tied: false });
  assert.deepEqual(outcome([212, 212, 90]), { best: 212, leaders: [0, 1], over: false, tied: true });
  assert.equal(outcome([150, 150]).tied, false);
});

test("totaux et rangs", () => {
  const rounds = [[hand([12]), BUST, hand([5])], [hand([1]), hand([8]), hand([8])]];
  assert.deepEqual(totals({ rounds, players: ["A", "B", "C"] }), [13, 8, 13]);
  assert.deepEqual(totals({ rounds: [], players: ["A", "B"] }), [0, 0]);
  assert.deepEqual(ranks([13, 8, 13]), [1, 3, 1]);
});

test("composition des paquets : 79 et 92 cartes Numéro, 6 modificateurs", () => {
  const count = (cards) => cards.reduce((a, c) => a + copies(c), 0);
  assert.equal(count(deck(false).numbers), 79);
  assert.equal(count(deck(false).modifiers), 6);
  assert.equal(count(deck(true).numbers), 92);
  assert.equal(count(deck(true).modifiers), 6);
});

test("Revenge, exemple du livret, p. 6", () => {
  const cards = [3, 11, 5, 7, 10, 8, 4];
  assert.equal(score(hand(cards.slice(0, 6)), true), 44);
  assert.equal(score(hand(cards, ["/2", "-4"]), true), 48 / 2 - 4 + 15);
});

test("Revenge : ÷2 arrondit en dessous, puis viennent les malus", () => {
  assert.equal(score(hand([12, 9], ["/2"]), true), 10);
  assert.equal(score(hand([12, 9], ["/2", "-6"]), true), 4);
});

test("Revenge : jamais sous 0, et le bonus s'ajoute après le plancher", () => {
  assert.equal(score(hand([3], ["-10"]), true), 0);
  assert.equal(score(hand([], ["-2"]), true), 0);
  assert.equal(score(hand([0, 1, 2, 3, 4, 5, 6], ["/2", "-10", "-8"]), true), 15);
});

test("Revenge : le Zéro annule tout, sauf avec un Flip 7", () => {
  assert.equal(score(hand([0, 12, 11]), true), 0);
  assert.equal(score(hand([0, 12, 11]), false), 23);
  assert.equal(score(hand([0, 1, 2, 3, 4, 5, 6]), true), 36);
});

test("Revenge : les deux 13 marquent et comptent pour le Flip 7", () => {
  assert.equal(score(hand([13, LUCKY]), true), 26);
  assert.equal(score(hand([13, LUCKY, 1, 2, 3, 4, 5]), true), 41 + 15);
});

test("le total de la partie suit son mode", () => {
  const rounds = [[hand([0, 12]), hand([5])]];
  assert.deepEqual(totals({ rounds, players: ["A", "B"], revenge: true }), [0, 5]);
  assert.deepEqual(totals({ rounds, players: ["A", "B"], revenge: false }), [12, 5]);
});

test("détenteurs d'une carte, hors soi-même et hors joueurs sautés", () => {
  const round = [hand([1], ["x2"]), BUST, null, hand([2])];
  assert.deepEqual(holders(round, 3, 1), [0]);
  assert.deepEqual(holders(round, 3, "x2"), [0]);
  assert.deepEqual(holders(round, 0, 1), []);
});
