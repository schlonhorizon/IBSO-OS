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
})();
