// IBSO Frontend – Vanilla JS, Hash-Routing
'use strict';

const $view = document.getElementById('view');
const state = { series: [], norms: [], groups: [], profiles: [] };
const STATUSES = ['Entwurf', 'Gültig', 'Zurückgezogen'];

// ---------- Utils ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const groupOf = (code) => Math.floor(code / 1000) * 1000;
const fmtDate = (s) => s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–';
const getAuthor = () => { try { return localStorage.getItem('ibso.author') || ''; } catch { return ''; } };
const setAuthor = (v) => { try { localStorage.setItem('ibso.author', v); } catch {} };
const seriesBy = (code) => state.series.find(s => s.code === code);
// ---------- Mitarbeiter ----------
const profileFor = (name) => {
  const k = String(name || '').trim().toLowerCase();
  return k ? state.profiles.find(p => p.name.toLowerCase() === k || p.slug === k) : undefined;
};
const photo = (p) => `/team/${p.slug}.jpg`;
// Autorname als Link aufs Profil (nur außerhalb anderer Links verwenden)
function authorLink(name) {
  const p = profileFor(name);
  if (!p) return esc(name || 'unbekannt');
  return `<a class="person" href="#/profil/${p.slug}"><img class="person__img" src="${photo(p)}" alt="" width="22" height="22">${esc(p.name)}</a>`;
}
// Auswahlfeld für Autoren: feste Mitarbeiter, dazu ein alter Freitext-Name, falls vorhanden
function authorSelect(id, name, selected) {
  const sel = String(selected || '').trim();
  const known = profileFor(sel);
  return `<select id="${id}" name="${name}">
    <option value="">– Kein Autor –</option>
    ${state.profiles.map(p => `<option ${known && known.slug === p.slug ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
    ${sel && !known ? `<option selected>${esc(sel)}</option>` : ''}
  </select>`;
}
function normsOf(p) {
  return state.norms.filter(n => profileFor(n.created_by)?.slug === p.slug);
}

const groupLabel = (g) => `IBSO ${String(g).slice(0, 1)}XXX`;
const groupName = (g) => state.groups.find(x => x.code === g)?.title || '';
const groupFull = (g) => groupName(g) ? `${groupLabel(g)} - ${groupName(g)}` : groupLabel(g);
// Reihen als <optgroup>s nach Hauptgruppe, für Auswahlfelder
function seriesOptions(selected) {
  const gs = [...new Set(state.series.map(s => groupOf(s.code)))].sort((a, b) => a - b);
  return gs.map(g => `<optgroup label="${esc(groupFull(g))}">${state.series.filter(s => groupOf(s.code) === g)
    .map(s => `<option value="${s.code}" ${String(s.code) === String(selected) ? 'selected' : ''}>IBSO ${s.code} - ${esc(s.title)}</option>`).join('')}</optgroup>`).join('');
}

async function api(path, opts = {}) {
  const res = await fetch(path, {
    ...opts,
    headers: { 'Content-Type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Fehler ${res.status}`);
  return data;
}

async function load() {
  [state.series, state.norms, state.groups, state.profiles] = await Promise.all([api('/api/series'), api('/api/norms'), api('/api/groups'), api('/api/profiles')]);
}

let toastTimer;
function toast(msg, isError = false) {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.toggle('is-error', isError);
  t.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('is-on'), 2600);
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast(`„${text}“ kopiert`); }
  catch { toast('Kopieren nicht möglich', true); }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-copy]');
  if (b) { e.preventDefault(); copy(b.dataset.copy); }
});

function parseHash() {
  const h = location.hash.replace(/^#/, '') || '/';
  const [p, q] = h.split('?');
  return { parts: p.split('/').filter(Boolean), params: new URLSearchParams(q || '') };
}

function setNav(key) {
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('is-active', a.dataset.nav === key));
}

// ---------- Router ----------
async function render() {
  const { parts, params } = parseHash();
  try {
    await load();
    window.IBSOTafeln?.update(state);
    if (parts[0] === 'verzeichnis') { setNav('verzeichnis'); viewList(params); }
    else if (parts[0] === 'neu') { setNav('neu'); viewGenerator(params); }
    else if (parts[0] === 'norm' && parts[1]) { setNav('verzeichnis'); viewDetail(Number(parts[1])); }
    else if (parts[0] === 'team') { setNav('team'); viewTeam(); }
    else if (parts[0] === 'profil' && parts[1]) { setNav('team'); viewProfile(parts[1]); }
    else { setNav('tafel'); viewBoard(); }
  } catch (err) {
    $view.innerHTML = `<div class="empty"><strong>Verbindung gestört</strong>${esc(err.message)}</div>`;
  }
  $view.focus({ preventScroll: true });
}
window.addEventListener('hashchange', () => {
  document.querySelectorAll('details.navmenu[open]').forEach(d => { d.open = false; });
  window.scrollTo(0, 0); render();
});
document.addEventListener('click', (e) => {
  document.querySelectorAll('details.navmenu[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; });
});

// ---------- Normtafel ----------
function viewBoard() {
  const groups = new Set([1000, 2000, 3000, ...state.series.map(s => groupOf(s.code))]);
  const cols = [...groups].sort((a, b) => a - b).map(g => {
    const list = state.series.filter(s => groupOf(s.code) === g);
    const tiles = list.map(s => `
      <a class="tile" href="#/verzeichnis?reihe=${s.code}">
        <div class="tile__code">IBSO ${s.code}</div>
        <div class="tile__title">${esc(s.title)}</div>
        <div class="tile__meta"><span>${s.norm_count} ${s.norm_count === 1 ? 'Norm' : 'Normen'}</span>
          <span>${s.next_number ? `Nächste: <b>${s.next_number}</b>` : 'voll'}</span></div>
      </a>`).join('');
    const total = list.reduce((n, s) => n + s.norm_count, 0);
    return `<section class="board__col">
      <div class="board__head">
        <div class="board__titles">
          <h2>${groupLabel(g)}${groupName(g) ? `<span class="board__name"> - ${esc(groupName(g))}</span>` : ''}</h2>
          <span class="board__count">${list.length} ${list.length === 1 ? 'Reihe' : 'Reihen'} · ${total} ${total === 1 ? 'Norm' : 'Normen'}</span>
        </div>
        <button class="board__edit" type="button" data-group-edit="${g}" title="Hauptgruppe benennen">${groupName(g) ? 'Umbenennen' : 'Benennen'}</button>
      </div>
      ${tiles}
      <button class="tile tile--empty" data-new-series="${g}">${groupLabel(g)} – Reihe anlegen +</button>
    </section>`;
  }).join('');

  const valid = state.norms.filter(n => n.status === 'Gültig').length;
  $view.innerHTML = `
    <section class="hero">
      <video class="hero__video" autoplay muted loop playsinline preload="auto" poster="/hero-poster.jpg" aria-hidden="true">
        <source src="/hero.mp4" type="video/mp4">
      </video>
      <div class="hero__shade" aria-hidden="true"></div>
      <div class="hero__content">
        <p class="eyebrow">IBSO-Hauptquartier · Normtafel</p>
        <h1 class="h1">Ein Standard für alles, was wir bauen.</h1>
        <p class="lead">Alle Normreihen auf einen Blick. Reihe anklicken für ihre Baupläne oder direkt eine neue Norm mit fortlaufender ID anlegen.</p>
        <div class="actions actions--flush">
          <a class="btn btn--primary" href="#/neu">+ Neue Norm</a>
          <button class="btn btn--ghost" data-new-series="">+ Neue Hauptgruppe</button>
        </div>
      </div>
    </section>
    <div class="stats">
      <div class="stat"><div class="stat__n">${state.series.length}</div><div class="stat__l">Normreihen</div></div>
      <div class="stat"><div class="stat__n">${state.norms.length}</div><div class="stat__l">Normen gesamt</div></div>
      <div class="stat"><div class="stat__n">${valid}</div><div class="stat__l">Gültig</div></div>
    </div>
    <div class="board">${cols}</div>
    ${teamStats()}`;
  fillBars();

  $view.querySelectorAll('[data-new-series]').forEach(b =>
    b.addEventListener('click', () => seriesModal(b.dataset.newSeries ? Number(b.dataset.newSeries) : null)));
  $view.querySelectorAll('[data-group-edit]').forEach(b =>
    b.addEventListener('click', () => groupModal(Number(b.dataset.groupEdit))));
}

function groupModal(g) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `
    <form class="modal__box">
      <p class="eyebrow">Hauptgruppe</p>
      <h2>${groupLabel(g)} benennen</h2>
      <div class="field"><label for="grp-title">Name</label>
        <input id="grp-title" name="title" maxlength="200" value="${esc(groupName(g))}" placeholder="z. B. Energie">
        <span class="hint">Erscheint als „${groupLabel(g)} - Name“. Leer lassen entfernt den Namen.</span></div>
      <div class="actions">
        <button class="btn btn--primary" type="submit">Speichern</button>
        <button class="btn btn--ghost" type="button" data-close>Abbrechen</button>
      </div>
    </form>`;
  const close = () => m.remove();
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  m.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/api/groups/${g}`, { method: 'PUT', body: { title: new FormData(e.target).get('title') } });
      toast('Hauptgruppe gespeichert'); close(); render();
    } catch (err) { toast(err.message, true); }
  });
  document.body.appendChild(m);
  m.querySelector('#grp-title').focus();
}

function suggestSeriesCode(group) {
  const taken = new Set(state.series.map(s => s.code));
  if (group != null) {
    for (let c = group; c < group + 1000; c += 100) if (!taken.has(c)) return c;
    return '';
  }
  for (let g = 1000; g <= 9000; g += 1000) {
    if (![...taken].some(c => groupOf(c) === g)) return g;
  }
  return '';
}

function seriesModal(group, existing) {
  const code = existing ? existing.code : suggestSeriesCode(group);
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `
    <form class="modal__box">
      <p class="eyebrow">${existing ? 'Reihe bearbeiten' : 'Neue Normreihe'}</p>
      <h2>${existing ? `IBSO ${existing.code}` : 'Reihe anlegen'}</h2>
      <div class="field"><label for="s-code">Reihennummer</label>
        <input id="s-code" name="code" type="number" min="1000" max="9900" step="100" value="${esc(code)}" ${existing ? 'disabled' : 'required'}>
        <span class="hint">Hunderter, z. B. 2200. Normen darin bekommen 2201, 2202 …</span></div>
      ${!existing && (group == null || !groupName(group)) ? `<div class="field"><label for="s-group">Name der Hauptgruppe (optional)</label>
        <input id="s-group" name="group_title" maxlength="200" placeholder="z. B. Energie">
        <span class="hint">Wird nur gesetzt, wenn die Hauptgruppe noch keinen Namen hat.</span></div>` : ''}
      <div class="field"><label for="s-title">Bezeichnung</label>
        <input id="s-title" name="title" required maxlength="200" value="${esc(existing?.title)}" placeholder="z. B. Energieversorgung"></div>
      <div class="field"><label for="s-desc">Beschreibung (optional)</label>
        <textarea id="s-desc" name="description" maxlength="2000" class="ta-short">${esc(existing?.description)}</textarea></div>
      <div class="actions">
        <button class="btn btn--primary" type="submit">${existing ? 'Speichern' : 'Reihe anlegen'}</button>
        <button class="btn btn--ghost" type="button" data-close>Abbrechen</button>
        ${existing && existing.norm_count === 0 ? '<button class="btn btn--danger push-right" type="button" data-del>Löschen</button>' : ''}
      </div>
    </form>`;
  const close = () => m.remove();
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  m.querySelector('[data-del]')?.addEventListener('click', async () => {
    if (!confirm(`Reihe IBSO ${existing.code} löschen?`)) return;
    try { await api(`/api/series/${existing.code}`, { method: 'DELETE' }); close(); toast('Reihe gelöscht'); location.hash = '#/'; render(); }
    catch (err) { toast(err.message, true); }
  });
  m.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      if (existing) {
        await api(`/api/series/${existing.code}`, { method: 'PUT', body: { title: fd.get('title'), description: fd.get('description') } });
        toast('Reihe gespeichert');
      } else {
        const s = await api('/api/series', { method: 'POST', body: { code: Number(fd.get('code')), title: fd.get('title'), description: fd.get('description'), author: getAuthor() } });
        const gt = String(fd.get('group_title') || '').trim();
        if (gt && !groupName(groupOf(s.code))) await api(`/api/groups/${groupOf(s.code)}`, { method: 'PUT', body: { title: gt } });
        toast(`IBSO ${s.code} angelegt`);
      }
      close(); render();
    } catch (err) { toast(err.message, true); }
  });
  document.body.appendChild(m);
  m.querySelector(existing ? '#s-title' : '#s-code').focus();
}

// ---------- Verzeichnis ----------
function viewList(params) {
  const reihe = params.get('reihe') || '';
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const autor = params.get('autor') || '';
  const s = reihe ? seriesBy(Number(reihe)) : null;
  const others = [...new Set(state.norms.map(n => n.created_by.trim()).filter(x => x && !profileFor(x)))]
    .sort((a, b) => a.localeCompare(b, 'de'));
  const authors = [...state.profiles.map(p => p.name), ...others];

  $view.innerHTML = `
    <p class="eyebrow">Verzeichnis</p>
    <div class="head-row"><h1 class="h1">${s ? `IBSO ${s.code}` : 'Alle Normen'}</h1>
      <div class="actions actions--flush">
        ${s ? `<button class="btn btn--ghost" id="edit-series">Reihe bearbeiten</button>` : ''}
        <a class="btn btn--primary" href="#/neu${s ? `?reihe=${s.code}` : ''}">+ Norm anlegen</a></div></div>
    ${s ? `<p class="lead">${esc(s.title)}${s.description ? ` – ${esc(s.description)}` : ''}</p>` : `<p class="lead">Alle Baupläne mit ihrer IBSO-Nummer. Suche nach Nummer, Titel, Bauplanname, Tag oder Autor.</p>`}
    <div class="filters">
      <input class="search" id="q" type="search" placeholder="Suchen … z. B. 1104, Rauchkraftwerk, Zug" value="${esc(q)}" aria-label="Suche">
      <select id="f-reihe" aria-label="Reihe"><option value="">Alle Reihen</option>
        ${seriesOptions(reihe)}</select>
      <select id="f-status" aria-label="Status"><option value="">Alle Status</option>
        ${STATUSES.map(x => `<option ${x === status ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <select id="f-autor" aria-label="Autor"><option value="">Alle Autoren</option>
        ${authors.map(x => `<option ${x === autor ? 'selected' : ''}>${esc(x)}</option>`).join('')}
        <option value="__none" ${autor === '__none' ? 'selected' : ''}>Ohne Autor</option></select>
    </div>
    <div id="results"></div>`;

  const $q = $view.querySelector('#q'), $r = $view.querySelector('#f-reihe'), $s = $view.querySelector('#f-status'), $a = $view.querySelector('#f-autor');
  const draw = () => {
    const term = $q.value.trim().toLowerCase();
    const rs = $r.value ? Number($r.value) : null;
    const st = $s.value;
    const au = $a.value;
    const hits = state.norms.filter(n =>
      (!rs || n.series_code === rs) && (!st || n.status === st) &&
      (!au || (au === '__none' ? !n.created_by.trim() : n.created_by.trim() === au)) &&
      (!term || [n.ibso_id, String(n.number), n.title, n.blueprint_name, n.tags, n.description, n.created_by]
        .some(v => String(v).toLowerCase().includes(term))));
    const out = $view.querySelector('#results');
    if (!hits.length) {
      out.innerHTML = state.norms.length
        ? `<div class="empty"><strong>Keine Treffer</strong>Suche oder Filter anpassen.</div>`
        : `<div class="empty"><strong>Noch keine Normen</strong>Leg die erste über „+ Neue Norm“ an.</div>`;
      return;
    }
    const bySeries = new Map();
    hits.forEach(n => { if (!bySeries.has(n.series_code)) bySeries.set(n.series_code, []); bySeries.get(n.series_code).push(n); });
    out.innerHTML = `<div class="list">${[...bySeries].map(([code, ns]) => `
      <div class="list__series"><b>IBSO ${code}</b><span>${esc(seriesBy(code)?.title || '')}</span><em>${ns.length}</em></div>
      ${ns.map(n => `<a class="item" href="#/norm/${n.id}">
        <span class="item__id">${esc(n.ibso_id)}</span>
        <span class="item__title">${esc(n.title)}${n.created_by ? `<small class="item__author">${esc(profileFor(n.created_by)?.name || n.created_by)}</small>` : ''}</span>
        <span class="item__bp" title="${esc(n.blueprint_name)}">${esc(n.blueprint_name || '–')}</span>
        <span class="badge badge--${esc(n.status)}">${esc(n.status)}</span></a>`).join('')}`).join('')}</div>`;
  };
  const sync = () => {
    const p = new URLSearchParams();
    if ($r.value) p.set('reihe', $r.value);
    if ($s.value) p.set('status', $s.value);
    if ($a.value) p.set('autor', $a.value);
    if ($q.value.trim()) p.set('q', $q.value.trim());
    history.replaceState(null, '', `#/verzeichnis${p.toString() ? '?' + p : ''}`);
  };
  $q.addEventListener('input', () => { draw(); sync(); });
  $r.addEventListener('change', () => { sync(); render(); });
  $s.addEventListener('change', () => { draw(); sync(); });
  $a.addEventListener('change', () => { draw(); sync(); });
  $view.querySelector('#edit-series')?.addEventListener('click', () => seriesModal(null, s));
  draw();
  if (q) $q.focus();
}

// ---------- Generator ----------
function viewGenerator(params) {
  if (!state.series.length) {
    $view.innerHTML = `<div class="empty"><strong>Keine Normreihen</strong>Lege zuerst auf der <a href="#/">Normtafel</a> eine Reihe an.</div>`;
    return;
  }
  const preSeries = Number(params.get('reihe')) || state.series[0].code;
  const prePart = Number(params.get('teil_von')) || '';
  let mode = prePart ? 'part' : 'auto';
  const baseNumbers = [...new Set(state.norms.map(n => n.number))].sort((a, b) => a - b);

  $view.innerHTML = `
    <p class="eyebrow">ID-Generator</p>
    <h1 class="h1">Neue Norm</h1>
    <p class="lead">Reihe wählen, Bauplan beschreiben – die IBSO-Nummer wird automatisch fortlaufend vergeben und ist sofort für alle sichtbar.</p>
    <div class="gen">
      <form class="panel" id="gen-form" autocomplete="off">
        <span class="label">Nummernvergabe</span>
        <div class="seg" role="tablist">
          <button type="button" data-mode="auto">Nächste freie Nummer</button>
          <button type="button" data-mode="part">Neuer Teil (-1, -2 …)</button>
          <button type="button" data-mode="manual">Wunschnummer</button>
        </div>
        <div class="field" data-for="auto"><label for="g-series">Normreihe</label>
          <select id="g-series">${seriesOptions(preSeries)}</select></div>
        <div class="field" data-for="part"><label for="g-partof">Teil von Norm</label>
          <select id="g-partof">${baseNumbers.length ? baseNumbers.map(n => `<option value="${n}" ${n === prePart ? 'selected' : ''}>IBSO ${n} – ${esc(state.norms.find(x => x.number === n)?.title)}</option>`).join('') : '<option value="">Noch keine Normen vorhanden</option>'}</select>
          <span class="hint">Für Varianten eines Bauplans, z. B. IBSO 1101-1 (Mk1) und 1101-2 (Mk2).</span></div>
        <div class="field" data-for="manual"><label for="g-number">Wunschnummer</label>
          <input id="g-number" type="number" min="1001" max="9999" placeholder="z. B. 1105">
          <span class="hint">Muss in einer bestehenden Reihe liegen und noch frei sein.</span></div>

        <div class="field"><label for="g-title">Titel der Norm *</label>
          <input id="g-title" name="title" required maxlength="200" placeholder="z. B. Standard-Fundamentraster 8×8 m"></div>
        <div class="field"><label for="g-bp">Bauplanname im Spiel</label>
          <input id="g-bp" name="blueprint_name" maxlength="200" placeholder="Wird automatisch mit der ID vorbelegt">
          <span class="hint">So sollte der Blueprint im Bauplan-Designer heißen.</span></div>
        <div class="field"><label for="g-desc">Beschreibung</label>
          <textarea id="g-desc" name="description" maxlength="5000" placeholder="Maße, Ein-/Ausgänge, Durchsatz, Hinweise zur Verwendung …"></textarea></div>
        <div class="row2">
          <div class="field"><label for="g-status">Status</label>
            <select id="g-status" name="status">${STATUSES.map(s => `<option>${s}</option>`).join('')}</select></div>
          <div class="field"><label for="g-author">Autor (optional)</label>
            ${authorSelect('g-author', 'author', getAuthor())}</div>
        </div>
        <div class="field"><label for="g-tags">Tags</label>
          <input id="g-tags" name="tags" maxlength="300" placeholder="Komma-getrennt, z. B. Fundament, Mk2, Zug"></div>
        <button class="btn btn--primary" type="submit" id="g-submit">Norm anlegen &amp; ID vergeben</button>
      </form>

      <aside class="gen__preview">
        <div class="plate">
          <div class="plate__label">IBSO · Vorschau</div>
          <div class="plate__id" id="p-id">IBSO ····</div>
          <div class="plate__title" id="p-title"></div>
          <div class="plate__series" id="p-series"></div>
        </div>
        <p class="preview-note">Die endgültige Nummer wird beim Speichern vergeben. Legt jemand anderes gleichzeitig eine Norm in derselben Reihe an, rückt sie automatisch eine Stelle weiter.</p>
      </aside>
    </div>`;

  const f = (id) => $view.querySelector(id);
  const $pid = f('#p-id'), $ptitle = f('#p-title'), $pseries = f('#p-series'), $bp = f('#g-bp');
  let preview = null, bpTouched = false, reqId = 0;

  const bpDefault = () => preview ? `${preview.ibso_id} - ${f('#g-title').value.trim()}` : '';

  async function updatePreview() {
    const my = ++reqId;
    $pid.classList.add('is-loading');
    try {
      if (mode === 'auto') preview = await api(`/api/next?series=${f('#g-series').value}`);
      else if (mode === 'part') preview = f('#g-partof').value ? await api(`/api/next?part_of=${f('#g-partof').value}`) : null;
      else {
        const n = Number(f('#g-number').value);
        preview = n ? { number: n, part: 0, ibso_id: `IBSO ${n}` } : null;
      }
    } catch (err) { preview = null; if (my === reqId) toast(err.message, true); }
    if (my !== reqId) return;
    $pid.classList.remove('is-loading');
    $pid.textContent = preview ? preview.ibso_id : 'IBSO ····';
    const code = preview ? Math.floor(preview.number / 100) * 100 : null;
    const s = code ? seriesBy(code) : null;
    $pseries.textContent = s ? `Reihe IBSO ${s.code} · ${s.title}` : (mode === 'manual' && preview ? 'Keine passende Reihe' : '');
    updateText();
  }
  function updateText() {
    $ptitle.textContent = f('#g-title').value.trim() || 'Titel der Norm';
    if (!bpTouched) $bp.value = f('#g-title').value.trim() ? bpDefault() : '';
  }
  function setMode(m) {
    mode = m;
    $view.querySelectorAll('[data-mode]').forEach(b => b.classList.toggle('is-on', b.dataset.mode === m));
    $view.querySelectorAll('[data-for]').forEach(el => { el.hidden = el.dataset.for !== m; });
    updatePreview();
  }

  $view.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => setMode(b.dataset.mode)));
  f('#g-series').addEventListener('change', updatePreview);
  f('#g-partof').addEventListener('change', updatePreview);
  f('#g-number').addEventListener('input', updatePreview);
  f('#g-title').addEventListener('input', updateText);
  $bp.addEventListener('input', () => { bpTouched = $bp.value.trim() !== ''; });

  f('#gen-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const author = String(fd.get('author') || '').trim();
    if (author) setAuthor(author);
    const body = {
      title: fd.get('title'), description: fd.get('description'), status: fd.get('status'), tags: fd.get('tags'), author,
      blueprint_name: bpTouched ? fd.get('blueprint_name') : '',
    };
    if (mode === 'auto') body.series_code = Number(f('#g-series').value);
    if (mode === 'part') body.part_of = Number(f('#g-partof').value);
    if (mode === 'manual') body.number = Number(f('#g-number').value);
    f('#g-submit').disabled = true;
    try {
      // Leerer Bauplanname → Server setzt „IBSO <vergebene ID> <Titel>“
      const n = await api('/api/norms', { method: 'POST', body });
      viewDone(n);
    } catch (err) { toast(err.message, true); f('#g-submit').disabled = false; }
  });

  setMode(mode);
  f('#g-title').focus();
}

function viewDone(n) {
  const s = seriesBy(n.series_code);
  $view.innerHTML = `
    <div class="done">
      <p class="eyebrow">Norm angelegt</p>
      <h1 class="h1">ID vergeben</h1>
      <div class="plate">
        <div class="plate__label">IBSO · Registriert</div>
        <div class="plate__id">${esc(n.ibso_id)}</div>
        <div class="plate__title">${esc(n.title)}</div>
        <div class="plate__series">Reihe IBSO ${n.series_code}${s ? ` · ${esc(s.title)}` : ''}</div>
      </div>
      <div class="done__actions">
        <button class="btn btn--primary" data-copy="${esc(n.blueprint_name || n.ibso_id)}">Bauplanname kopieren</button>
        <button class="btn" data-copy="${esc(n.ibso_id)}">ID kopieren</button>
        <a class="btn btn--ghost" href="#/norm/${n.id}">Zur Norm</a>
        <a class="btn btn--ghost" href="#/neu?reihe=${n.series_code}&_=${Date.now()}">Weitere Norm</a>
      </div>
    </div>`;
}

// ---------- Detail ----------
function viewDetail(id) {
  const n = state.norms.find(x => x.id === id);
  if (!n) { $view.innerHTML = `<div class="empty"><strong>Norm nicht gefunden</strong><a href="#/verzeichnis">Zum Verzeichnis</a></div>`; return; }
  const s = seriesBy(n.series_code);
  const tags = n.tags.split(',').map(t => t.trim()).filter(Boolean);

  $view.innerHTML = `
    <p class="eyebrow"><a href="#/verzeichnis?reihe=${n.series_code}">← IBSO ${n.series_code}${s ? ' · ' + esc(s.title) : ''}</a></p>
    <div class="detail">
      <article>
        <div class="detail__id">${esc(n.ibso_id)} <button class="copy" data-copy="${esc(n.ibso_id)}">Kopieren</button></div>
        <h1 class="h1 h1--detail">${esc(n.title)}</h1>
        <span class="badge badge--${esc(n.status)}">${esc(n.status)}</span>
        <div class="detail__desc">${esc(n.description)}</div>
        <div class="actions">
          <button class="btn" id="d-edit">Bearbeiten</button>
          <a class="btn btn--ghost" href="#/neu?teil_von=${n.number}">+ Teil anlegen</a>
          <button class="btn btn--danger" id="d-del">Löschen</button>
        </div>
      </article>
      <dl class="meta">
        <div><dt>Bauplanname im Spiel</dt><dd class="mono">${esc(n.blueprint_name || '–')}
          ${n.blueprint_name ? `<button class="copy" data-copy="${esc(n.blueprint_name)}">Kopieren</button>` : ''}</dd></div>
        <div><dt>Tags</dt><dd>${tags.length ? `<span class="tags">${tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</span>` : '–'}</dd></div>
        <div><dt>Angelegt</dt><dd>${authorLink(n.created_by)} · ${fmtDate(n.created_at)}</dd></div>
        <div><dt>Zuletzt geändert</dt><dd>${authorLink(n.updated_by)} · ${fmtDate(n.updated_at)}</dd></div>
      </dl>
    </div>`;

  $view.querySelector('#d-del').addEventListener('click', async () => {
    if (!confirm(`${n.ibso_id} „${n.title}“ wirklich löschen? Die Nummer wird wieder frei.`)) return;
    try { await api(`/api/norms/${n.id}`, { method: 'DELETE' }); toast(`${n.ibso_id} gelöscht`); location.hash = `#/verzeichnis?reihe=${n.series_code}`; }
    catch (err) { toast(err.message, true); }
  });
  $view.querySelector('#d-edit').addEventListener('click', () => viewEdit(n));
}

function viewEdit(n) {
  $view.innerHTML = `
    <p class="eyebrow"><a href="#/norm/${n.id}">← Abbrechen</a></p>
    <h1 class="h1">${esc(n.ibso_id)} bearbeiten</h1>
    <form class="panel panel--edit" id="e-form">
      <div class="field"><label for="e-title">Titel *</label><input id="e-title" name="title" required maxlength="200" value="${esc(n.title)}"></div>
      <div class="field"><label for="e-bp">Bauplanname im Spiel</label><input id="e-bp" name="blueprint_name" maxlength="200" value="${esc(n.blueprint_name)}"></div>
      <div class="field"><label for="e-desc">Beschreibung</label><textarea id="e-desc" name="description" maxlength="5000">${esc(n.description)}</textarea></div>
      <div class="row2">
        <div class="field"><label for="e-status">Status</label><select id="e-status" name="status">${STATUSES.map(s => `<option ${s === n.status ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        <div class="field"><label for="e-author">Geändert von (optional)</label>${authorSelect('e-author', 'author', getAuthor())}</div>
      </div>
      <div class="field"><label for="e-creator">Autor der Norm</label>${authorSelect('e-creator', 'created_by', n.created_by)}</div>
      <div class="field"><label for="e-tags">Tags</label><input id="e-tags" name="tags" maxlength="300" value="${esc(n.tags)}"></div>
      <div class="actions"><button class="btn btn--primary" type="submit">Speichern</button><a class="btn btn--ghost" href="#/norm/${n.id}">Abbrechen</a></div>
    </form>`;
  $view.querySelector('#e-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    if (body.author) setAuthor(body.author.trim());
    try { await api(`/api/norms/${n.id}`, { method: 'PUT', body }); toast('Gespeichert'); location.hash = `#/norm/${n.id}`; render(); }
    catch (err) { toast(err.message, true); }
  });
}

// ---------- Statistik: Normen je Mitarbeiter ----------
function teamStats(withLink = true) {
  const rows = state.profiles.map(p => {
    const ns = normsOf(p);
    return { p, total: ns.length, valid: ns.filter(n => n.status === 'Gültig').length };
  });
  const unknown = state.norms.filter(n => !profileFor(n.created_by)).length;
  const max = Math.max(1, ...rows.map(r => r.total), unknown);
  rows.sort((a, b) => b.total - a.total || a.p.sort - b.p.sort);
  return `
    <section class="teamstats">
      <div class="head-row"><h2 class="h2">Normen je Mitarbeiter</h2>${withLink ? '<a class="btn btn--ghost" href="#/team">Zum Team</a>' : ''}</div>
      <ol class="teamstats__list">
        ${rows.map((r, i) => `<li class="teamstats__row">
          <span class="teamstats__rank">${i + 1}</span>
          <a class="teamstats__who" href="#/profil/${r.p.slug}"><img src="${photo(r.p)}" alt="" width="44" height="44">${esc(r.p.name)}</a>
          <span class="teamstats__bar" aria-hidden="true"><span class="teamstats__fill" data-pct="${(r.total / max * 100).toFixed(1)}"></span><span class="teamstats__fill teamstats__fill--valid" data-pct="${(r.valid / max * 100).toFixed(1)}"></span></span>
          <span class="teamstats__n">${r.total}<small>${r.valid} gültig</small></span>
        </li>`).join('')}
        ${unknown ? `<li class="teamstats__row teamstats__row--other">
          <span class="teamstats__rank">–</span><span class="teamstats__who">Ohne / andere Autoren</span>
          <span class="teamstats__bar" aria-hidden="true"><span class="teamstats__fill" data-pct="${(unknown / max * 100).toFixed(1)}"></span></span>
          <span class="teamstats__n">${unknown}</span></li>` : ''}
      </ol>
      <p class="teamstats__legend"><span class="teamstats__key"></span>Normen gesamt <span class="teamstats__key teamstats__key--valid"></span>davon gültig</p>
    </section>`;
}
// Balkenbreiten per CSSOM setzen (Inline-Styles sind per CSP gesperrt)
function fillBars() {
  $view.querySelectorAll('[data-pct]').forEach(el => { el.style.width = `${el.dataset.pct}%`; });
}

// ---------- Team ----------
function viewTeam() {
  $view.innerHTML = `
    <p class="eyebrow">Personalabteilung</p>
    <h1 class="h1">Das Team</h1>
    <p class="lead">Alle IBSO-Mitarbeiter mit ihren Akten. Karte anklicken für Profil und Normen.</p>
    <div class="team">
      ${state.profiles.map(p => {
        const ns = normsOf(p);
        return `<a class="member${p.fun ? ' member--fun' : ''}" href="#/profil/${p.slug}">
          <img class="member__img" src="${photo(p)}" alt="${esc(p.name)}" width="600" height="600">
          <span class="member__body">
            <span class="member__name">${esc(p.name)}</span>
            <span class="member__title">${esc(p.title || (p.fun ? 'Spaßmitarbeiter' : 'Mitarbeiter'))}</span>
            <span class="member__n">${ns.length} ${ns.length === 1 ? 'Norm' : 'Normen'}</span>
          </span>
        </a>`;
      }).join('')}
    </div>
    ${teamStats(false)}`;
  fillBars();
}

function viewProfile(slug) {
  const p = state.profiles.find(x => x.slug === slug);
  if (!p) { $view.innerHTML = `<div class="empty"><strong>Profil nicht gefunden</strong><a href="#/team">Zum Team</a></div>`; return; }
  const ns = normsOf(p).sort((a, b) => a.number - b.number || a.part - b.part);
  const valid = ns.filter(n => n.status === 'Gültig').length;
  const bySeries = new Map();
  ns.forEach(n => bySeries.set(n.series_code, (bySeries.get(n.series_code) || 0) + 1));
  const fav = [...bySeries].sort((a, b) => b[1] - a[1])[0];
  const field = (label, val) => `<div><dt>${label}</dt><dd>${val ? esc(val) : '<span class="muted">–</span>'}</dd></div>`;

  $view.innerHTML = `
    <div class="head-row">
      <p class="eyebrow">Mitarbeiterakte${p.fun ? ' · Spaßmitarbeiter' : ''}</p>
      <label class="switcher"><span class="label">Mitarbeiter</span>
        <select id="p-switch">${state.profiles.map(x => `<option value="${x.slug}" ${x.slug === p.slug ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
      </label>
    </div>
    <div class="profile">
      <img class="profile__img" src="${photo(p)}" alt="${esc(p.name)}" width="600" height="600">
      <div class="profile__main">
        <h1 class="h1">${esc(p.name)}</h1>
        <p class="profile__title">${esc(p.title || (p.fun ? 'Spaßmitarbeiter' : 'Mitarbeiter der IBSO'))}</p>
        ${p.motto ? `<blockquote class="profile__motto">„${esc(p.motto)}“</blockquote>` : ''}
        <div class="stats stats--tight">
          <div class="stat"><div class="stat__n">${ns.length}</div><div class="stat__l">Normen</div></div>
          <div class="stat"><div class="stat__n">${valid}</div><div class="stat__l">Gültig</div></div>
          <div class="stat"><div class="stat__n">${ns.length - valid}</div><div class="stat__l">Entwurf / zurückgez.</div></div>
          <div class="stat"><div class="stat__n stat__n--mono">${fav ? fav[0] : '–'}</div><div class="stat__l">Lieblingsreihe</div></div>
        </div>
        <dl class="meta">
          ${field('Funktion', p.title)}
          ${field('Spezialgebiet', p.specialty)}
          ${field('Lieblingsbauteil', p.favorite)}
          ${field('Über mich', p.bio)}
        </dl>
        <div class="actions"><button class="btn" id="p-edit">Akte bearbeiten</button>
          <a class="btn btn--ghost" href="#/verzeichnis?autor=${encodeURIComponent(p.name)}">Im Verzeichnis</a></div>
      </div>
    </div>
    <h2 class="h2 h2--spaced">Normen von ${esc(p.name)}</h2>
    ${ns.length ? `<div class="list">${ns.map(n => `<a class="item" href="#/norm/${n.id}">
        <span class="item__id">${esc(n.ibso_id)}</span>
        <span class="item__title">${esc(n.title)}</span>
        <span class="item__bp" title="${esc(n.blueprint_name)}">${esc(n.blueprint_name || '–')}</span>
        <span class="badge badge--${esc(n.status)}">${esc(n.status)}</span></a>`).join('')}</div>`
      : `<div class="empty"><strong>Noch keine Normen</strong>${p.fun ? 'Rudolf denkt noch nach. Das kann dauern.' : `<a href="#/neu">Erste Norm anlegen</a>`}</div>`}`;

  $view.querySelector('#p-switch').addEventListener('change', (e) => { location.hash = `#/profil/${e.target.value}`; });
  $view.querySelector('#p-edit').addEventListener('click', () => profileModal(p));
}

function profileModal(p) {
  const m = document.createElement('div');
  m.className = 'modal';
  m.innerHTML = `
    <form class="modal__box modal__box--wide">
      <p class="eyebrow">Mitarbeiterakte</p>
      <h2>${esc(p.name)}</h2>
      <div class="row2">
        <div class="field"><label for="pr-title">Funktion</label><input id="pr-title" name="title" maxlength="80" value="${esc(p.title)}" placeholder="z. B. Leiter Logistik"></div>
        <div class="field"><label for="pr-spec">Spezialgebiet</label><input id="pr-spec" name="specialty" maxlength="120" value="${esc(p.specialty)}" placeholder="z. B. Zugnetze"></div>
      </div>
      <div class="row2">
        <div class="field"><label for="pr-fav">Lieblingsbauteil</label><input id="pr-fav" name="favorite" maxlength="120" value="${esc(p.favorite)}" placeholder="z. B. Fließband Mk5"></div>
        <div class="field"><label for="pr-motto">Motto</label><input id="pr-motto" name="motto" maxlength="160" value="${esc(p.motto)}"></div>
      </div>
      <div class="field"><label for="pr-bio">Über mich</label><textarea id="pr-bio" name="bio" maxlength="2000" class="ta-short">${esc(p.bio)}</textarea></div>
      <div class="actions">
        <button class="btn btn--primary" type="submit">Speichern</button>
        <button class="btn btn--ghost" type="button" data-close>Abbrechen</button>
      </div>
    </form>`;
  const close = () => m.remove();
  m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-close]')) close(); });
  m.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  m.querySelector('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api(`/api/profiles/${p.slug}`, { method: 'PUT', body: Object.fromEntries(new FormData(e.target)) });
      toast('Akte gespeichert'); close(); render();
    } catch (err) { toast(err.message, true); }
  });
  document.body.appendChild(m);
  m.querySelector('#pr-title').focus();
}

// ---------- Hell/Dunkel ----------
document.getElementById('theme-toggle').addEventListener('click', () => {
  const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  try { localStorage.setItem('ibso.theme', next); } catch {}
});

render();
