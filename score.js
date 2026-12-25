export const NUMBERS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
export const MODIFIERS = ["+2", "+4", "+6", "+8", "+10", "x2"];
export const TARGET = 200;
export const FLIP7_BONUS = 15;

// Un seul paquet ; la règle en conseille un second au-delà de 18 joueurs.
export const MAX_PLAYERS = 18;

export const isFlip7 = (entry) => !entry.bust && entry.numbers.length === 7;

// Livret 3.1, p. 8 et 10 : ×2 ne double que les cartes Numéro, puis viennent les +N, puis le bonus.
export function breakdown(entry) {
  if (entry.bust) return { sum: 0, doubled: false, extra: 0, bonus: 0, total: 0 };
  const sum = entry.numbers.reduce((a, b) => a + b, 0);
  const doubled = entry.modifiers.includes("x2");
  const extra = entry.modifiers.filter((m) => m !== "x2").reduce((a, m) => a + Number(m), 0);
  const bonus = isFlip7(entry) ? FLIP7_BONUS : 0;
  return { sum, doubled, extra, bonus, total: sum * (doubled ? 2 : 1) + extra + bonus };
}

export const score = (entry) => breakdown(entry).total;

export const totals = (rounds, playerCount) =>
  Array.from({ length: playerCount }, (_, p) => rounds.reduce((a, round) => a + score(round[p]), 0));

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

export const copies = (card) => (typeof card === "string" || card === 0 ? 1 : card);
