// Capacitor embarque un dossier à part ; la racine reste servie par GitHub Pages. sw.js n'y va pas : tout est déjà local.
import { cpSync, rmSync } from "node:fs";

const FILES = [
  "index.html", "confidentialite.html", "style.css", "app.js", "native.js", "score.js",
  "manifest.webmanifest", "marque.svg", "icon.svg", "icon-180.png", "icon-512.png",
  "fonts/dela-gothic-one.woff2", "fonts/familjen-grotesk.woff2",
];

rmSync("www", { recursive: true, force: true });
for (const file of FILES) cpSync(file, `www/${file}`);
