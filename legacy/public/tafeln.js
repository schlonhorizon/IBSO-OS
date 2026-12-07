// IBSO Werbemasten – Tafeln links und rechts neben dem Inhalt (ab 1600 px Breite)
// Sprüche aus der Spielstadt + Daten-Tafeln aus dem Verzeichnis. Keine Inline-Styles (CSP).
'use strict';
(function () {
  const PERIOD = 12000;                       // Wechsel je Position
  const OFFSETS = { 'left-s': 0, 'left-l': 4000, 'left-m': 8000, 'right-s': 2000, 'right-l': 6000, 'right-m': 10000 };
  const wide = window.matchMedia('(min-width: 1600px) and (min-height: 800px)');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const groupOf = (code) => Math.floor(code / 1000) * 1000;

  // ---------- Piktogramme (selbst gezeichnet) ----------
  const ICON = {
    truck: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M1 6h13v10H1zM14.5 9h4.5l4 4v3h-8.5z"/><circle cx="5.5" cy="18" r="2.6"/><circle cx="18" cy="18" r="2.6"/></svg>',
    thumb: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 10h4v11H2zM8 21V10l4-8c1.7 0 3 1.3 3 3v3h5.5c1.2 0 2.1 1.1 1.9 2.3l-1.6 8.5c-.2.7-.8 1.2-1.5 1.2z"/></svg>',
    star: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7L12 17.6 5.8 21.1l1.4-7L2 9.3l7-.8z"/></svg>',
    jug: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 1.5h6v3H9z" fill="#4d8bd8"/><path d="M6 6.5c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2v13c0 1.1-.9 2-2 2H8c-1.1 0-2-.9-2-2z" fill="#d9f2ff"/><path d="M6 11h12v2H6z" fill="#a9dcf5"/></svg>',
    cube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2l9 5-9 5-9-5z" fill="#eef6fc"/><path d="M3 7l9 5v10l-9-5z" fill="#b9d6ee"/><path d="M21 7l-9 5v10l9-5z" fill="#d6e8f6"/></svg>',
    holly: '<svg viewBox="0 0 30 24" aria-hidden="true"><ellipse cx="9" cy="9" rx="8" ry="3.6" transform="rotate(-28 9 9)" fill="#1f9a3a"/><ellipse cx="21" cy="9" rx="8" ry="3.6" transform="rotate(28 21 9)" fill="#2bb24a"/><circle cx="12.5" cy="15" r="3" fill="#f08a3c"/><circle cx="17.5" cy="15" r="3" fill="#e8553f"/><circle cx="15" cy="19" r="3" fill="#f0703c"/></svg>',
    radiation: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 3.34A10 10 0 0 1 17 3.34L13.75 8.97A3.5 3.5 0 0 0 10.25 8.97Z"/><path d="M22 12A10 10 0 0 1 17 20.66L13.75 15.03A3.5 3.5 0 0 0 15.5 12Z"/><path d="M7 20.66A10 10 0 0 1 2 12L8.5 12A3.5 3.5 0 0 0 10.25 15.03Z"/><circle cx="12" cy="12" r="2.2"/></svg>',
    belt: '<svg viewBox="0 0 64 40" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="square" aria-hidden="true"><path d="M2 34h10c6 0 6-10 12-10s6 12 12 12 4-22 10-22 6 16 10 16"/><path d="M2 8h12c5 0 5 14 11 14S31 4 38 4s5 18 12 18h12"/><path d="M14 20c4-8 10 8 16 0s10 10 16 2"/></svg>',
    alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2L23 21H1z" fill="#ffffff"/><path d="M11 9h2v6h-2zM11 17h2v2h-2z" fill="#e8432e"/></svg>',
    stamp: '<svg viewBox="0 0 120 120" aria-hidden="true"><g transform="rotate(-14 60 60)" fill="none" stroke="#1f8a4c"><circle cx="60" cy="60" r="54" stroke-width="5"/><circle cx="60" cy="60" r="44" stroke-width="2"/><path d="M14 52h92M14 70h92" stroke-width="2"/><text x="60" y="66" text-anchor="middle" fill="#1f8a4c" stroke="none" font-family="Arial Black, Arial, sans-serif" font-weight="900" font-size="16" letter-spacing="0.5">GEPRÜFT</text><text x="60" y="38" text-anchor="middle" fill="#1f8a4c" stroke="none" font-family="Arial, sans-serif" font-weight="700" font-size="11" letter-spacing="3">IBSO</text><text x="60" y="84" text-anchor="middle" fill="#1f8a4c" stroke="none" font-family="Arial, sans-serif" font-weight="700" font-size="7.5" letter-spacing="1">NORMGERECHT</text></g></svg>',
    clock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l4 3"/></svg>',
    steel: '<svg viewBox="0 0 60 48" aria-hidden="true"><path d="M4 30 L30 42 L56 30 L56 34 L30 46 L4 34 Z" fill="#8c8f93"/><path d="M4 18 L30 6 L56 18 L30 30 Z" fill="#b9bcc0"/><path d="M4 18 L30 30 L30 42 L4 30 Z" fill="#6f7377"/><path d="M30 30 L56 18 L56 30 L30 42 Z" fill="#9a9da1"/><path d="M12 16 L38 28 M20 12 L46 24 M28 8 L54 20" stroke="#e07a52" stroke-width="2.4"/></svg>',
  };

  // ---------- Daten aus dem Verzeichnis ----------
  let data = { series: [], norms: [], groups: [], profiles: [] };

  function latestNorm() {
    return data.norms.reduce((a, n) => (!a || n.id > a.id ? n : a), null);
  }
  function employeeOfMonth() {
    const month = new Date().toISOString().slice(0, 7);
    const counts = new Map();
    data.norms.forEach(n => {
      const who = (n.created_by || '').trim();
      if (who && String(n.created_at).startsWith(month)) counts.set(who, (counts.get(who) || 0) + 1);
    });
    let best = null;
    counts.forEach((c, who) => { if (!best || c > best.count) best = { who, count: c }; });
    return best;
  }
  function seriesWithFreeNumbers() {
    return data.series.map(s => {
      const used = new Set(data.norms.filter(n => n.number > s.code && n.number < s.code + 100).map(n => n.number));
      return { code: s.code, free: 99 - used.size };
    }).filter(s => s.free > 0);
  }
  function emptyGroup() {
    const used = new Set(data.series.map(s => groupOf(s.code)));
    for (let g = 1000; g <= 9000; g += 1000) if (!used.has(g)) return g;
    return null;
  }

  // ---------- Tafeln je Format ----------
  // Jede Funktion liefert HTML oder null (dann wird die Tafel übersprungen).
  const ADS = {
    s: [
      { id: 'lkw', html: () => `<div class="tafel tafel--green tafel--row"><span class="tafel__iconbox">${ICON.truck}</span>
        <p class="tafel__txt tafel__txt--caps tafel__txt--glow">Für mehr LKWs! Gegen die LKW-Hater!</p></div>` },
      { id: 'drink', html: () => `<div class="tafel tafel--yellow tafel--row"><span class="tafel__icon tafel__icon--52">${ICON.thumb}</span>
        <p class="tafel__txt tafel__txt--20">Don't drink and drive!</p></div>` },
      { id: 'fresh', html: () => {
        const n = latestNorm();
        if (!n) return null;
        return `<button type="button" class="tafel tafel--neon tafel--stack" data-copy="${esc(n.blueprint_name || n.ibso_id)}" title="Bauplanname kopieren">
          <span class="tafel__kicker">Frisch genormt</span><span class="tafel__id">${esc(n.ibso_id)}</span>
          <span class="tafel__txt tafel__txt--clip">${esc(n.title)}. Jetzt kopieren →</span></button>`;
      } },
      { id: 'emptygroup', html: () => {
        const g = emptyGroup();
        if (!g) return null;
        return `<a href="#/" class="tafel tafel--paper tafel--stack tafel--center"><span class="tafel__id tafel__id--dark">IBSO ${String(g).slice(0, 1)}XXX</span>
          <span class="tafel__txt">Diese Fläche ist frei. Wie eure Hauptgruppe.</span></a>`;
      } },
    ],
    m: [
      { id: 'mdm', html: () => {
        const e = employeeOfMonth();
        if (!e) return null;
        const k = e.who.toLowerCase();
        const p = data.profiles.find(x => x.name.toLowerCase() === k || x.slug === k);
        const name = p ? p.name : e.who;
        const href = p ? `#/profil/${p.slug}` : `#/verzeichnis?autor=${encodeURIComponent(e.who)}`;
        return `<a href="${href}" class="tafel tafel--orange tafel--stack">
          <span class="tafel__head"><span class="tafel__kicker">Mitarbeiter des Monats</span><span class="tafel__icon tafel__icon--28">${ICON.star}</span></span>
          <span class="tafel__who">${p ? `<img class="tafel__avatar" src="/team/${p.slug}.jpg" alt="">` : ''}
            <span class="tafel__big${name.length > (p ? 5 : 7) ? ' tafel__big--long' : ''}">${esc(name)}</span></span>
          <span class="tafel__txt">${e.count} ${e.count === 1 ? 'Norm' : 'Normen'} angelegt.<br>Applaus.</span></a>`;
      } },
      { id: 'gin', html: () => `<div class="tafel tafel--pink tafel--col"><span class="tafel__icon tafel__icon--56">${ICON.jug}</span>
        <p class="tafel__txt tafel__txt--18 tafel__txt--outline">Probier den neuen Gin Tonic mit Eis! Nur bei der FixBrauerei.</p></div>` },
      { id: 'beton', html: () => `<div class="tafel tafel--blue tafel--col"><span class="tafel__icon tafel__icon--52">${ICON.cube}</span>
        <p class="tafel__txt tafel__txt--22 tafel__txt--caps tafel__txt--glow">Beton gefällig? Bald als IBSO-Norm.</p></div>` },
      { id: 'zukunft', html: () => `<div class="tafel tafel--gradient tafel--col"><span class="tafel__icon tafel__icon--holly">${ICON.holly}</span>
        <p class="tafel__txt tafel__txt--20 tafel__txt--glow">Für eine bessere Zukunft. Ob ihr wollt oder nicht.</p></div>` },
      { id: 'effizient', html: () => `<div class="tafel tafel--sky tafel--col"><span class="tafel__icon tafel__icon--60">${ICON.radiation}</span>
        <p class="tafel__txt tafel__txt--19 tafel__txt--glow">Warum effizient sein, wenn IBSO noch effizienter sein kann?</p></div>` },
      { id: 'frei', html: () => {
        const list = seriesWithFreeNumbers();
        if (!list.length) return null;
        const s = list[Math.floor(Math.random() * list.length)];
        return `<a href="#/neu?reihe=${s.code}" class="tafel tafel--accent tafel--stack">
          <span class="tafel__kicker">Reihe ${s.code}</span><span class="tafel__big tafel__big--num">${s.free}</span>
          <span class="tafel__txt">${s.free === 1 ? 'Nummer frei.<br>Letzte Chance.' : 'Nummern frei.<br>Solange der Vorrat reicht.'}</span></a>`;
      } },
    ],
    l: [
      { id: 'steel', html: () => `<div class="tafel tafel--stripes tafel--col tafel--center"><span class="tafel__icon tafel__icon--steel">${ICON.steel}</span>
        <p class="tafel__txt tafel__txt--steel">Für<br>stahlharte<br>Typen:<br>IBSO Steel</p></div>` },
      { id: 'arbeit', html: () => `<div class="tafel tafel--dots tafel--col tafel--center">
        <p class="tafel__txt tafel__txt--claim">Deine Arbeit.<br>Unser Erfolg.<br><span>IBSO.</span></p></div>` },
      { id: 'spaghetti', html: () => `<a href="#/verzeichnis" class="tafel tafel--blueprint tafel--col tafel--center">
        <span class="tafel__icon tafel__icon--belt">${ICON.belt}</span>
        <span class="tafel__txt tafel__txt--big">Förderband-Spaghetti?</span>
        <span class="tafel__txt tafel__txt--big tafel__txt--neon">Nicht mit uns.</span>
        <span class="tafel__kicker">Normen im Verzeichnis →</span></a>` },
      { id: 'meldung', html: () => `<div class="tafel tafel--alert tafel--col tafel--center">
        <span class="tafel__icon tafel__icon--76">${ICON.alert}</span>
        <p class="tafel__txt tafel__txt--big tafel__txt--caps">Abweichungen von der Norm werden gemeldet.</p>
        <p class="tafel__txt">Danke für Ihr Verständnis.</p></div>` },
      { id: 'stempel', html: () => `<a href="#/neu" class="tafel tafel--stamp tafel--col tafel--center">
        <span class="tafel__icon tafel__icon--stamp">${ICON.stamp}</span>
        <span class="tafel__txt tafel__txt--big">Heute schon genormt?</span>
        <span class="tafel__kicker">+ Neue Norm</span></a>` },
      { id: 'ueberstunden', html: () => `<div class="tafel tafel--dusk tafel--col tafel--center">
        <span class="tafel__icon tafel__icon--60 tafel__icon--neon">${ICON.clock}</span>
        <p class="tafel__txt tafel__txt--big">Überstunden sind eine Investition in deine Zukunft.</p>
        <p class="tafel__txt tafel__txt--neon">Vor allem in unsere.</p></div>` },
    ],
  };

  // ---------- Positionen ----------
  const slots = [];
  const partner = (slot) => slots.find(x => x !== slot && x.fmt === slot.fmt);

  function show(slot, animate) {
    const list = ADS[slot.fmt].map(a => ({ id: a.id, html: a.html() })).filter(a => a.html);
    if (!list.length) { slot.el.innerHTML = ''; slot.cur = null; return; }
    let i = slot.n % list.length;
    const other = partner(slot);
    if (list.length > 1 && other && list[i].id === other.cur) i = (i + 1) % list.length;
    if (animate && list[i].id === slot.cur) {         // gleiche Tafel wie vorher: nicht neu flackern
      const bar = slot.el.querySelector('.tafel__bar');
      if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; bar.style.animationDuration = `${PERIOD}ms`; }
      return;
    }
    slot.cur = list[i].id;
    slot.el.innerHTML = list[i].html.replace(/<\/(div|a|button)>\s*$/,
      '<span class="tafel__glare" aria-hidden="true"></span><span class="tafel__bar" aria-hidden="true"></span></$1>');
    const bar = slot.el.querySelector('.tafel__bar');
    if (bar) bar.style.animationDuration = `${Math.max(1000, slot.due - Date.now())}ms`;
    // Lichtreflex nicht auf allen Tafeln gleichzeitig
    const glare = slot.el.querySelector('.tafel__glare');
    if (glare) glare.style.animationDelay = `-${(Math.random() * 7).toFixed(2)}s`;
    // Wechsel-Flackern: eigene Abdeckung über der neuen Tafel, die sich danach selbst entfernt.
    // Kein filter, kein Dauer-Zustand am Slot: der Inhalt bleibt immer sichtbar darunter.
    if (animate && !reduce.matches) {
      const flash = document.createElement('span');
      flash.className = 'tafel__flash';
      flash.setAttribute('aria-hidden', 'true');
      slot.el.firstElementChild?.appendChild(flash);
      const drop = () => flash.remove();
      flash.addEventListener('animationend', drop);
      setTimeout(drop, 800);
    }
  }

  const active = () => document.documentElement.getAttribute('data-tafeln') !== 'off' && wide.matches && !document.hidden;

  let started = false;
  function start() {
    const now = Date.now();
    document.querySelectorAll('[data-slot]').forEach(el => {
      const key = el.dataset.slot;
      const side = key.split('-')[0];
      const fmt = key.split('-')[1];
      slots.push({ el, key, fmt, n: side === 'left' ? 0 : 1, cur: null, due: now + PERIOD + OFFSETS[key] });
    });
    slots.forEach(s => show(s, false));
    setInterval(() => {
      const t = Date.now();
      if (!active() || reduce.matches) { slots.forEach(s => { if (t >= s.due) s.due = t + PERIOD; }); return; }
      slots.forEach(s => {
        if (t >= s.due) { s.n += 1; s.due = t + PERIOD; show(s, true); }
      });
    }, 500);
    started = true;
  }

  // ---------- Schalter ----------
  function syncToggle() {
    const on = document.documentElement.getAttribute('data-tafeln') !== 'off';
    const btn = document.getElementById('tafel-toggle');
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(on));
    btn.querySelector('.tafel-toggle__state').textContent = on ? 'An' : 'Aus';
  }
  document.getElementById('tafel-toggle')?.addEventListener('click', () => {
    const next = document.documentElement.getAttribute('data-tafeln') === 'off' ? 'on' : 'off';
    document.documentElement.setAttribute('data-tafeln', next);
    try { localStorage.setItem('ibso.ads', next); } catch {}
    syncToggle();
  });
  syncToggle();

  // Von app.js nach jedem Laden der Daten aufgerufen
  window.IBSOTafeln = {
    update(state) {
      data = { series: state.series || [], norms: state.norms || [], groups: state.groups || [], profiles: state.profiles || [] };
      if (!started) start();
    },
  };
})();
