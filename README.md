# Compteur Flip 7

Application web pour compter les points au Flip 7. On touche les cartes posées devant chaque joueur, l'application calcule le score, tourne le donneur et annonce le vainqueur. Elle s'installe sur l'écran d'accueil et marche hors ligne ; la partie reste dans le navigateur (`localStorage`).

## Règles appliquées (livret officiel, édition 3.1)

- Score : somme des cartes Numéro, doublée par ×2, puis les +N, puis 15 points pour sept cartes différentes. Le 0 compte pour le Flip 7.
- Un joueur qui saute marque 0. Un seul Flip 7 par manche.
- La partie finit à la manche où un joueur atteint 200 : le plus haut total gagne. Égalité en tête : on rejoue une manche ([FAQ de l'éditeur](https://theop.games/pages/flip-7-faqs)).
- Mode Revenge, au choix sur l'écran d'accueil : voir ci-dessous.
- Un seul paquet, donc 18 joueurs au plus. Une carte épuisée dans la manche est signalée.

### Mode Revenge (*Flip 7: With a Vengeance*, livret édition 1)

- Score : somme des cartes Numéro, divisée par deux avec ÷2 (arrondie en dessous), moins les malus sans passer sous 0, puis 15 points pour un Flip 7.
- Le Zéro met la manche à 0, sauf avec un Flip 7 : les cartes comptent alors normalement.
- Le 13 chanceux permet d'avoir deux 13, qui marquent et comptent tous deux pour le Flip 7.
- On saisit les cartes restées devant chaque joueur en fin de manche : vols, échanges et défausses sont déjà passés.
- Le Brutal Mode du livret (scores négatifs, 15 points retirés à un autre joueur) n'est pas géré.

## Lancer

```sh
python3 -m http.server 8000
```

Puis http://localhost:8000. Aucune dépendance ni étape de build. L'installation et le mode hors ligne demandent HTTPS (ou localhost).

## Tester

```sh
node --test
```

`score.js` porte les règles, `app.js` l'interface, `sw.js` le mode hors ligne. Polices sous licence OFL (`fonts/`).
