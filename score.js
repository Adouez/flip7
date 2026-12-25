// Le 13 chanceux est une carte à part : lui seul permet d'avoir deux 13 devant soi.
export const LUCKY = "L13";

const CLASSIC = {
  numbers: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  modifiers: ["+2", "+4", "+6", "+8", "+10", "x2"],
};
const REVENGE = {
  numbers: [...CLASSIC.numbers, 13, LUCKY],
  modifiers: ["-2", "-4", "-6", "-8", "-10", "/2"],
};
export const deck = (revenge) => (revenge ? REVENGE : CLASSIC);

export const TARGET = 200;
export const FLIP7_BONUS = 15;

// Un seul paquet ; la règle en conseille un second au-delà de 18 joueurs.
export const MAX_PLAYERS = 18;

export const isFlip7 = (entry) => !entry.bust && entry.numbers.length === 7;

export const value = (card) => (card === LUCKY ? 13 : card);

// Livret Flip 7 (éd. 3.1), p. 8 et 10 ; livret With a Vengeance (éd. 1), p. 6, 8 et 12.
// ×2 et ÷2 ne touchent que les cartes Numéro. Le plancher à 0 passe avant le bonus de 15.
export function breakdown(entry, revenge) {
  if (entry.bust) return { sum: 0, factor: null, extra: 0, bonus: 0, zeroed: false, total: 0 };
  const sum = entry.numbers.reduce((a, card) => a + value(card), 0);
  const factor = entry.modifiers.find((m) => m === "x2" || m === "/2") ?? null;
  const extra = entry.modifiers.filter((m) => m !== factor).reduce((a, m) => a + Number(m), 0);
  const bonus = isFlip7(entry) ? FLIP7_BONUS : 0;
  const zeroed = Boolean(revenge) && entry.numbers.includes(0) && !bonus;
  const scaled = factor === "x2" ? sum * 2 : factor === "/2" ? Math.floor(sum / 2) : sum;
  return { sum, factor, extra, bonus, zeroed, total: zeroed ? 0 : Math.max(0, scaled + extra) + bonus };
}

export const score = (entry, revenge) => breakdown(entry, revenge).total;

export const totals = ({ rounds, players, revenge }) =>
  players.map((_, p) => rounds.reduce((a, round) => a + score(round[p], revenge), 0));

// `leaders` : indices des joueurs en tête. À égalité à 200 ou plus, tout le monde rejoue une manche.
export function outcome(scores) {
  const best = Math.max(...scores);
  const leaders = scores.flatMap((s, i) => (s === best ? [i] : []));
  const reached = best >= TARGET;
  return { best, leaders, over: reached && leaders.length === 1, tied: reached && leaders.length > 1 };
}

export const ranks = (scores) => scores.map((s) => 1 + scores.filter((other) => other > s).length);

// Index des joueurs qui détiennent déjà cette carte dans la manche ; plein quand le paquet n'en a plus.
export function holders(round, player, card) {
  return round.flatMap((entry, i) => {
    if (i === player || !entry || entry.bust) return [];
    return entry.numbers.includes(card) || entry.modifiers.includes(card) ? [i] : [];
  });
}

export function copies(card) {
  if (typeof card === "string" || card === 0) return 1;
  return card === 13 ? 12 : card;
}
