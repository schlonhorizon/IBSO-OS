// Theme vor dem ersten Rendern setzen (eigene Datei wegen CSP, im <head> geladen)
(function () {
  var t = null;
  try { t = localStorage.getItem('ibso.theme'); } catch (e) {}
  if (t !== 'light' && t !== 'dark') {
    t = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  document.documentElement.setAttribute('data-theme', t);
  // Werbemasten: beim ersten Besuch an
  var a = null;
  try { a = localStorage.getItem('ibso.ads'); } catch (e) {}
  document.documentElement.setAttribute('data-tafeln', a === 'off' ? 'off' : 'on');
})();
