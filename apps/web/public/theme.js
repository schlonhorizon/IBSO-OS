// Hell/Dunkel vor dem ersten Rendern setzen, damit nichts aufblitzt.
// Eigene Datei statt Inline-Skript wegen der CSP (script-src 'self').
// Gleiche Logik wie apps/web/src/core/theme.tsx.
(() => {
  let theme = null;
  try {
    theme = localStorage.getItem("ibso.theme");
  } catch {
    // Speicher nicht verfügbar: dem System folgen.
  }
  if (theme !== "light" && theme !== "dark") {
    theme = window.matchMedia?.("(prefers-color-scheme: light)").matches
      ? "light"
      : "dark";
  }
  document.documentElement.setAttribute("data-theme", theme);

  // Tafeln: beim ersten Besuch aktiv, Wahl unter ibso.tafeln gemerkt.
  let tafeln = null;
  try {
    tafeln = localStorage.getItem("ibso.tafeln");
  } catch {
    // Speicher nicht verfügbar: Standard aktiv.
  }
  document.documentElement.setAttribute(
    "data-tafeln",
    tafeln === "off" ? "off" : "on",
  );
})();
