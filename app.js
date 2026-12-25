import {
  breakdown, copies, deck, holders, isFlip7, LUCKY, MAX_PLAYERS, outcome, ranks, score, TARGET, totals, value,
} from "./score.js";
import { canShare, isNative, keepAwake, leave, load, onBack, share, store, systemBars, tick } from "./native.js";

const MIN_PLAYERS = 2;

// names, revenge : réglages de l'écran d'accueil, gardés d'une partie à l'autre.
// game : { players, revenge, firstDealer, rounds: Entry[][], current: (Entry|null)[] }
// Les parties enregistrées avant le mode Revenge n'ont pas `revenge` : elles sont classiques.
const state = { names: [], revenge: false, game: null, ...JSON.parse(await load()) };
const save = () => store(JSON.stringify(state));

const app = document.getElementById("app");
const sheet = document.getElementById("sheet");
const history = document.getElementById("history");

function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k.startsWith("--")) el.style.setProperty(k, v);
    else if (typeof v === "boolean") el.toggleAttribute(k, v);
    else el.setAttribute(k, v);
  }
  el.append(...children.filter((c) => c !== null));
  return el;
}

const points = (n) => `${n} point${n > 1 ? "s" : ""}`;
const list = (names) => new Intl.ListFormat("fr").format(names);
const cardLabel = (card) => String(value(card)).replace("x", "×").replace("/", "÷").replace("-", "−");

function render() {
  keepAwake(state.game !== null);
  if (!state.game) return renderSetup();
  const { current } = state.game;
  const result = outcome(totals(state.game));
  if (result.over && current.every((e) => e === null)) renderEnd(result);
  else renderBoard(result);
}

function commit() {
  save();
  render();
}

/* Accueil */

function renderSetup(message = "") {
  const { names } = state;
  const input = h("input", {
    id: "name", name: "name", autocomplete: "off", autocapitalize: "words", maxlength: "16",
    enterkeyhint: "done", placeholder: "Prénom", "aria-describedby": "name-error",
  });

  const add = (event) => {
    event.preventDefault();
    const name = input.value.trim();
    if (!name) return;
    if (names.some((n) => n.toLowerCase() === name.toLowerCase())) {
      renderSetup(`${name} est déjà dans la partie.`);
    } else {
      names.push(name);
      save();
      renderSetup();
    }
    document.getElementById("name")?.focus();
  };

  const move = (i) => {
    [names[i - 1], names[i]] = [names[i], names[i - 1]];
    save();
    renderSetup();
  };

  const remove = (i) => {
    names.splice(i, 1);
    save();
    renderSetup();
  };

  const toggleRevenge = () => {
    state.revenge = !state.revenge;
    save();
    renderSetup();
    document.getElementById("revenge").focus();
  };

  const full = names.length >= MAX_PLAYERS;
  app.className = "setup";
  app.replaceChildren(
    h("h1", { class: "title" }, "Belle ", h("img", { src: "marque.svg", alt: "" }), h("br"), "manche"),
    h("p", { class: "lede" }, "Les points du Flip 7, sans calcul. Ajoutez les joueurs dans l’ordre de la table : le premier distribue."),
    h("ol", { class: "names" }, ...names.map((name, i) =>
      h("li", {},
        h("span", { class: "names-name" }, name),
        i > 0 ? h("button", { class: "icon", type: "button", "aria-label": `Monter ${name}`, onclick: () => move(i) }, "↑") : null,
        h("button", { class: "icon", type: "button", "aria-label": `Retirer ${name}`, onclick: () => remove(i) }, "×"),
      ))),
    full
      ? h("p", { class: "note" }, `${MAX_PLAYERS} joueurs : le paquet est complet.`)
      : h("form", { class: "add", onsubmit: add },
        h("label", { for: "name", class: "sr" }, "Prénom du joueur"),
        input,
        h("button", { type: "submit" }, "Ajouter")),
    h("p", { id: "name-error", class: "note", role: "alert" }, message),
    h("button", {
      id: "revenge", class: "switch", type: "button", role: "switch",
      "aria-checked": String(state.revenge), onclick: toggleRevenge,
    }, h("span", {}, "Mode Revenge", h("small", {}, "Avec les cartes de Flip 7: With a Vengeance"))),
    h("p", { class: "about" }, h("a", { href: "confidentialite.html" }, "À propos et confidentialité")),
    h("div", { class: "bar" },
      h("button", {
        class: "primary", type: "button", disabled: names.length < MIN_PLAYERS,
        onclick: () => startGame([...names], 0, state.revenge),
      }, names.length < MIN_PLAYERS ? "Il faut deux joueurs" : `Jouer à ${names.length}`)),
  );
}

function startGame(players, firstDealer, revenge) {
  state.game = { players, revenge, firstDealer, rounds: [], current: players.map(() => null) };
  commit();
  scrollTo(0, 0);
}

function quit() {
  if (!confirm("Abandonner cette partie ? Les scores seront effacés.")) return;
  state.game = null;
  commit();
}

/* Table des scores */

const dealer = () => (state.game.firstDealer + state.game.rounds.length) % state.game.players.length;

// Prochain joueur sans score, en tournant depuis `from` inclus.
function nextPlayer(from) {
  const { current } = state.game;
  const order = current.map((_, i) => (from + i) % current.length);
  return order.find((i) => current[i] === null);
}

function playerRow(i, { total, rank, status, tag, onclick }) {
  const { players } = state.game;
  const content = [
    h("span", { class: "row-name" }, players[i], tag ? h("small", {}, tag) : null),
    status,
    h("span", { class: "row-total" }, String(total)),
  ];
  return h("li", { class: rank === 1 && total > 0 ? "row lead" : "row", "--p": Math.min(total / TARGET, 1) },
    onclick ? h("button", { type: "button", onclick }, ...content) : h("div", {}, ...content));
}

function entryStatus(entry) {
  if (!entry) return h("span", { class: "row-status empty" }, "à saisir");
  if (entry.bust) return h("span", { class: "row-status bust" }, "sauté");
  return h("span", { class: isFlip7(entry) ? "row-status flip" : "row-status" }, `+${score(entry, state.game.revenge)}`);
}

function renderBoard({ tied, leaders, best }) {
  const { players, rounds, current, revenge } = state.game;
  const scores = totals(state.game);
  const rank = ranks(scores);
  const next = nextPlayer((dealer() + 1) % players.length);
  const number = rounds.length + 1;

  app.className = "board";
  app.replaceChildren(
    h("header", { class: "top" },
      h("h1", {}, `Manche ${number}`, ...(revenge ? [h("small", {}, "Revenge")] : [])),
      h("nav", {},
        rounds.length ? h("button", { class: "link", type: "button", onclick: openHistory }, "Manches") : null,
        h("button", { class: "link", type: "button", onclick: quit }, "Quitter"))),
    ...(tied
      ? [h("p", { class: "note" }, `Égalité à ${best} entre ${list(leaders.map((i) => players[i]))} : on rejoue une manche.`)]
      : []),
    h("ol", { class: "rows" }, ...players.map((_, i) => playerRow(i, {
      total: scores[i], rank: rank[i], status: entryStatus(current[i]), tag: i === dealer() ? "distribue" : "",
      onclick: () => openSheet({ player: i, entries: current, title: `Manche ${number}`, after: advance }),
    }))),
    h("div", { class: "bar" },
      next === undefined
        ? h("button", { class: "primary", type: "button", onclick: closeRound }, `Clore la manche ${number}`)
        : h("button", {
          class: "primary", type: "button",
          onclick: () => openSheet({ player: next, entries: current, title: `Manche ${number}`, after: advance }),
        }, `Saisir : ${players[next]}`)),
  );
}

function advance(player) {
  const next = nextPlayer(player);
  if (next === undefined) return sheet.close();
  openSheet({ player: next, entries: state.game.current, title: `Manche ${state.game.rounds.length + 1}`, after: advance });
}

function closeRound() {
  const { game } = state;
  game.rounds.push(game.current);
  game.current = game.players.map(() => null);
  commit();
  scrollTo(0, 0);
}

/* Fin de partie */

function summary(order, scores, rank) {
  const { players, rounds } = state.game;
  return [
    `Belle manche ! ${players[order[0]]} gagne en ${rounds.length} manche${rounds.length > 1 ? "s" : ""}.`,
    ...order.map((i) => `${rank[i]}. ${players[i]} : ${points(scores[i])}`),
  ].join("\n");
}

function renderEnd({ leaders: [winner], best }) {
  const { players, rounds, firstDealer, revenge } = state.game;
  const scores = totals(state.game);
  const rank = ranks(scores);
  const order = players.map((_, i) => i).sort((a, b) => rank[a] - rank[b]);

  app.className = "end";
  app.replaceChildren(
    h("p", { class: "lede" }, `${best} points en ${rounds.length} manche${rounds.length > 1 ? "s" : ""}`),
    h("h1", { class: "title winner" }, `${players[winner]} gagne`),
    h("ol", { class: "rows" }, ...order.map((i) => playerRow(i, {
      total: scores[i], rank: rank[i], tag: "", status: h("span", { class: "row-status" }, rank[i] === 1 ? "1er" : `${rank[i]}e`),
    }))),
    h("nav", { class: "end-nav" },
      ...(canShare ? [h("button", { class: "link", type: "button", onclick: () => share(summary(order, scores, rank)) }, "Partager le résultat")] : []),
      h("button", { class: "link", type: "button", onclick: openHistory }, "Voir ou corriger les manches"),
      h("button", {
        class: "link", type: "button",
        onclick: () => { state.game = null; commit(); },
      }, "Changer les joueurs")),
    h("div", { class: "bar" },
      h("button", {
        class: "primary", type: "button",
        onclick: () => startGame(players, (firstDealer + rounds.length) % players.length, revenge),
      }, "Revanche")),
  );
}

/* Saisie des cartes d'un joueur */

function openSheet({ player, entries, title, after }) {
  const { players, revenge } = state.game;
  const saved = entries[player];
  const draft = {
    numbers: [...(saved?.numbers ?? [])],
    modifiers: [...(saved?.modifiers ?? [])],
    bust: saved?.bust ?? false,
  };
  const entry = () => (draft.bust ? { bust: true } : { numbers: draft.numbers, modifiers: draft.modifiers });
  const flip7Rival = entries.findIndex((e, i) => i !== player && e && isFlip7(e));

  const total = h("output", { class: "sheet-total" });
  const detail = h("p", { class: "sheet-detail", "aria-live": "polite" });
  const submit = h("button", { class: "primary", type: "button", onclick: () => {
    entries[player] = entry();
    tick();
    commit();
    after(player);
  } });

  const toggle = (pile, card) => {
    const owners = holders(entries, player, card);
    if (!pile.includes(card)) {
      if (owners.length >= copies(card)) {
        return refresh(`${card === LUCKY ? "Le 13 chanceux" : cardLabel(card)} est déjà chez ${list(owners.map((i) => players[i]))}.`);
      }
      if (pile === draft.numbers && pile.length === 7) return refresh("Sept cartes : la manche s’arrête là.");
      if (pile === draft.numbers && pile.length === 6 && flip7Rival >= 0) {
        return refresh(`${players[flip7Rival]} a déjà fait Flip 7 dans cette manche.`);
      }
      pile.push(card);
    } else {
      pile.splice(pile.indexOf(card), 1);
    }
    draft.bust = false;
    refresh();
  };

  const key = (pile, card, props = {}) => {
    const out = holders(entries, player, card).length >= copies(card);
    const el = h("button", {
      type: "button", class: out ? "card out" : "card", ...props, onclick: () => toggle(pile, card),
    }, cardLabel(card));
    return { el, on: () => !draft.bust && pile.includes(card) };
  };

  const cards = deck(revenge);
  const numbers = cards.numbers.map((n) => key(draft.numbers, n, {
    "--hue": String((value(n) * 83 + 10) % 360),
    ...(n === LUCKY ? { "aria-label": "13 chanceux", "data-lucky": "" } : {}),
  }));
  const modifiers = cards.modifiers.map((m) => key(draft.modifiers, m));
  const bust = h("button", {
    type: "button", class: "card bust-key",
    onclick: () => { draft.bust = !draft.bust; refresh(); },
  }, "Sauté");

  function refresh(message = "") {
    const b = breakdown(entry(), revenge);
    sheet.dataset.mood = draft.bust ? "bust" : b.bonus ? "flip" : "play";
    systemBars(sheet.dataset.mood === "flip" ? "LIGHT" : "DARK");
    for (const { el, on } of [...numbers, ...modifiers]) el.setAttribute("aria-pressed", on());
    bust.setAttribute("aria-pressed", draft.bust);
    total.textContent = b.total;
    const steps = [
      b.factor ? `${b.sum} ${b.factor === "x2" ? "×" : "÷"} 2` : `${b.sum}`,
      b.extra ? `${b.extra > 0 ? "+" : "−"} ${Math.abs(b.extra)}` : "",
      b.bonus ? `+ ${b.bonus} Flip 7` : "",
    ].filter(Boolean);
    detail.textContent = message
      || (draft.bust ? "Carte en double, aucun point"
        : b.zeroed ? "Le Zéro annule tout, sauf avec un Flip 7"
        : steps.length > 1 || b.factor ? steps.join(" ")
          : draft.numbers.length ? `${draft.numbers.length} carte${draft.numbers.length > 1 ? "s" : ""} sur 7`
            : "Touchez ses cartes");
    submit.textContent = draft.bust ? "Valider, 0 point" : `Valider ${points(b.total)}`;
  }

  sheet.replaceChildren(
    h("header", { class: "top" },
      h("h2", { id: "sheet-name" }, players[player]),
      h("nav", {},
        h("span", { class: "sheet-round" }, title),
        h("button", { class: "icon", type: "button", "aria-label": "Fermer sans valider", onclick: () => sheet.close() }, "×"))),
    h("div", { class: "sheet-score" }, total, detail),
    h("div", { class: revenge ? "pad wide" : "pad", role: "group", "aria-label": "Cartes Numéro" }, ...numbers.map((k) => k.el), bust),
    h("div", { class: "pad mods", role: "group", "aria-label": "Modificateurs" }, ...modifiers.map((k) => k.el)),
    h("div", { class: "bar" }, submit),
  );
  refresh();
  if (!sheet.open) sheet.showModal();
  sheet.scrollTop = 0;
}

/* Manches jouées */

function openHistory() {
  const { players, rounds, revenge } = state.game;
  const correct = (r, p) => openSheet({
    player: p, entries: rounds[r], title: `Correction, manche ${r + 1}`,
    after: () => { sheet.close(); openHistory(); },
  });

  history.replaceChildren(
    h("header", { class: "top" },
      h("h2", { id: "history-title" }, "Manches"),
      h("button", { class: "icon", type: "button", "aria-label": "Fermer", onclick: () => history.close() }, "×")),
    h("p", { class: "note" }, "Touchez un score pour le corriger."),
    h("div", { class: "scroll" },
      h("table", {},
        h("thead", {}, h("tr", {}, h("th", { scope: "col" }, h("span", { class: "sr" }, "Manche")),
          ...players.map((name) => h("th", { scope: "col" }, name)))),
        h("tbody", {}, ...rounds.map((round, r) => h("tr", {},
          h("th", { scope: "row" }, String(r + 1)),
          ...round.map((e, p) => h("td", {}, h("button", {
            type: "button", class: e.bust ? "cell bust" : isFlip7(e) ? "cell flip" : "cell",
            "aria-label": `${players[p]}, manche ${r + 1} : ${e.bust ? "sauté" : points(score(e, revenge))}. Corriger`,
            onclick: () => correct(r, p),
          }, e.bust ? "sauté" : String(score(e, revenge)))))))),
        h("tfoot", {}, h("tr", {}, h("th", { scope: "row" }, "Total"),
          ...totals(state.game).map((t) => h("td", {}, String(t))))))),
  );
  if (!history.open) history.showModal();
}

sheet.addEventListener("close", () => systemBars("LIGHT"));

onBack(() => {
  const top = [sheet, history].find((dialog) => dialog.open);
  if (top) top.close();
  else leave();
});

systemBars("LIGHT");
render();

if (!isNative && "serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
