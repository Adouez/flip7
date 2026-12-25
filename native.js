// Dans l'application Android, l'enveloppe Capacitor injecte `window.Capacitor` et ses plugins. Sur le web, rien de tel.
const plugins = globalThis.Capacitor?.isNativePlatform() ? globalThis.Capacitor.Plugins : null;

export const isNative = plugins !== null;

const KEY = "flip7";

// Android peut effacer le localStorage d'une application quand la place manque.
export const load = async () =>
  plugins ? (await plugins.Preferences.get({ key: KEY })).value : localStorage.getItem(KEY);

export function store(text) {
  if (plugins) plugins.Preferences.set({ key: KEY, value: text });
  else localStorage.setItem(KEY, text);
}

export const keepAwake = (on) => plugins?.KeepAwake[on ? "keepAwake" : "allowSleep"]();

export const tick = () => plugins?.Haptics.impact({ style: "LIGHT" });

// DARK : fond sombre, donc heure et batterie en clair.
export const systemBars = (background) => plugins?.SystemBars.setStyle({ style: background });

export const onBack = (listener) => plugins?.App.addListener("backButton", listener);

export const leave = () => plugins.App.minimizeApp();

export const canShare = isNative || "share" in navigator;

export async function share(text) {
  try {
    await (plugins ? plugins.Share.share({ text }) : navigator.share({ text }));
  } catch (error) {
    const cancelled = error.name === "AbortError" || error.message === "Share canceled";
    if (!cancelled) throw error;
  }
}
