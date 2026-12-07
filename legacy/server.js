// IBSO – Intergalaktische Baustandard Organisation
// Verzeichnis + ID-Generator. Keine externen Abhängigkeiten (Node >= 22.5, eingebautes SQLite).
'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const AUTH_USER = process.env.AUTH_USER || '';
const AUTH_PASSWORD = process.env.AUTH_PASSWORD || '';
const PUBLIC_DIR = path.join(__dirname, 'public');

if (!AUTH_USER || !AUTH_PASSWORD) {
  console.warn('[ibso] WARNUNG: AUTH_USER / AUTH_PASSWORD nicht gesetzt – alle Anfragen werden abgelehnt.');
}

fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'ibso.db'));
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;
  CREATE TABLE IF NOT EXISTS series (
    code        INTEGER PRIMARY KEY,
    title       TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    created_by  TEXT NOT NULL DEFAULT '',
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS norms (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    number         INTEGER NOT NULL,
    part           INTEGER NOT NULL DEFAULT 0,
    series_code    INTEGER NOT NULL REFERENCES series(code),
    title          TEXT NOT NULL,
    blueprint_name TEXT NOT NULL DEFAULT '',
    description    TEXT NOT NULL DEFAULT '',
    status         TEXT NOT NULL DEFAULT 'Entwurf',
    tags           TEXT NOT NULL DEFAULT '',
    created_by     TEXT NOT NULL DEFAULT '',
    created_at     TEXT NOT NULL DEFAULT (datetime('now')),
    updated_by     TEXT NOT NULL DEFAULT '',
    updated_at     TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (number, part)
  );
  CREATE TABLE IF NOT EXISTS groups (
    code  INTEGER PRIMARY KEY,
    title TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS profiles (
    slug       TEXT PRIMARY KEY,
    name       TEXT NOT NULL,
    sort       INTEGER NOT NULL DEFAULT 0,
    fun        INTEGER NOT NULL DEFAULT 0,
    title      TEXT NOT NULL DEFAULT '',
    specialty  TEXT NOT NULL DEFAULT '',
    favorite   TEXT NOT NULL DEFAULT '',
    motto      TEXT NOT NULL DEFAULT '',
    bio        TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

// Feste Mitarbeiter (Bilder liegen unter public/team/<slug>.jpg)
{
  const ins = db.prepare('INSERT OR IGNORE INTO profiles (slug, name, sort, fun, title, motto) VALUES (?, ?, ?, ?, ?, ?)');
  ins.run('tom', 'Tom', 1, 0, '', '');
  ins.run('grill', 'Grill', 2, 0, '', '');
  ins.run('schlon', 'Schlon', 3, 0, '', '');
  ins.run('flxwdns', 'FlxwDNS', 4, 0, '', '');
  ins.run('rudolf', 'Rudolf der Schneemann', 5, 1, 'Spaßmitarbeiter', 'Ich bleibe cool.');
}

// Bauplannamen im alten Standardformat „IBSO 1101 Titel“ auf „IBSO 1101 - Titel“ umstellen
db.exec(`
  UPDATE norms SET blueprint_name =
    'IBSO ' || number || CASE WHEN part > 0 THEN '-' || part ELSE '' END || ' - ' || title
  WHERE blueprint_name = 'IBSO ' || number || CASE WHEN part > 0 THEN '-' || part ELSE '' END || ' ' || title;
`);

// Startbelegung laut Normtafel im Spiel (nur wenn die Datenbank leer ist)
if (db.prepare('SELECT COUNT(*) AS n FROM series').get().n === 0) {
  const ins = db.prepare('INSERT INTO series (code, title, created_by) VALUES (?, ?, ?)');
  ins.run(1000, 'Bauplangrundlagen', 'IBSO');
  ins.run(1100, 'Grdl. Resourcen Norminisierung', 'IBSO');
  ins.run(1200, 'Erw. Resourcen Norminisierung', 'IBSO');
  ins.run(2100, 'Güter und Personal', 'IBSO');
}

const STATUSES = ['Entwurf', 'Gültig', 'Zurückgezogen'];

// ---------- Hilfsfunktionen ----------
class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

const str = (v, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function formatId(number, part) {
  return `IBSO ${number}${part ? '-' + part : ''}`;
}

function nextFreeNumber(seriesCode) {
  const used = new Set(
    db.prepare('SELECT DISTINCT number FROM norms WHERE number > ? AND number < ?')
      .all(seriesCode, seriesCode + 100).map(r => r.number)
  );
  for (let n = seriesCode + 1; n < seriesCode + 100; n++) if (!used.has(n)) return n;
  return null;
}

function nextFreePart(number) {
  const r = db.prepare('SELECT MAX(part) AS m FROM norms WHERE number = ?').get(number);
  return (r.m ?? 0) + 1;
}

function seriesOf(number) {
  return Math.floor(number / 100) * 100;
}

function normRow(r) {
  return { ...r, ibso_id: formatId(r.number, r.part) };
}

function getSeries(code) {
  return db.prepare('SELECT * FROM series WHERE code = ?').get(code);
}

function listSeries() {
  return db.prepare(`
    SELECT s.*, (SELECT COUNT(*) FROM norms n WHERE n.series_code = s.code) AS norm_count
    FROM series s ORDER BY s.code
  `).all().map(s => ({ ...s, next_number: nextFreeNumber(s.code) }));
}

function validateNormFields(body) {
  const title = str(body.title, 200);
  if (!title) throw new HttpError(400, 'Titel fehlt.');
  const status = STATUSES.includes(body.status) ? body.status : 'Entwurf';
  return {
    title,
    status,
    blueprint_name: str(body.blueprint_name, 200),
    description: str(body.description, 5000),
    tags: str(body.tags, 300),
  };
}

// ---------- API ----------
const routes = [];
const route = (method, pattern, handler) => routes.push({ method, pattern, handler });

route('GET', /^\/api\/series$/, () => listSeries());

route('POST', /^\/api\/series$/, (_m, body) => {
  const code = Number(body.code);
  if (!Number.isInteger(code) || code < 1000 || code > 9900 || code % 100 !== 0) {
    throw new HttpError(400, 'Reihennummer muss ein Hunderter zwischen 1000 und 9900 sein (z. B. 2200).');
  }
  if (getSeries(code)) throw new HttpError(409, `IBSO ${code} ist bereits vergeben.`);
  const title = str(body.title, 200);
  if (!title) throw new HttpError(400, 'Titel der Reihe fehlt.');
  db.prepare('INSERT INTO series (code, title, description, created_by) VALUES (?, ?, ?, ?)')
    .run(code, title, str(body.description, 2000), str(body.author, 60));
  return { ...getSeries(code), norm_count: 0, next_number: nextFreeNumber(code) };
});

route('PUT', /^\/api\/series\/(\d+)$/, (m, body) => {
  const code = Number(m[1]);
  if (!getSeries(code)) throw new HttpError(404, 'Reihe nicht gefunden.');
  const title = str(body.title, 200);
  if (!title) throw new HttpError(400, 'Titel der Reihe fehlt.');
  db.prepare('UPDATE series SET title = ?, description = ? WHERE code = ?')
    .run(title, str(body.description, 2000), code);
  return getSeries(code);
});

route('DELETE', /^\/api\/series\/(\d+)$/, (m) => {
  const code = Number(m[1]);
  const n = db.prepare('SELECT COUNT(*) AS n FROM norms WHERE series_code = ?').get(code).n;
  if (n > 0) throw new HttpError(409, 'Reihe enthält noch Normen und kann nicht gelöscht werden.');
  db.prepare('DELETE FROM series WHERE code = ?').run(code);
  return { ok: true };
});

route('GET', /^\/api\/groups$/, () =>
  db.prepare('SELECT * FROM groups ORDER BY code').all());

route('PUT', /^\/api\/groups\/(\d+)$/, (m, body) => {
  const code = Number(m[1]);
  if (code < 1000 || code > 9000 || code % 1000 !== 0) {
    throw new HttpError(400, 'Hauptgruppe muss ein Tausender zwischen 1000 und 9000 sein.');
  }
  const title = str(body.title, 200);
  if (!title) db.prepare('DELETE FROM groups WHERE code = ?').run(code);
  else db.prepare('INSERT INTO groups (code, title) VALUES (?, ?) ON CONFLICT(code) DO UPDATE SET title = excluded.title').run(code, title);
  return { code, title };
});

route('GET', /^\/api\/profiles$/, () =>
  db.prepare('SELECT * FROM profiles ORDER BY sort, name').all());

route('PUT', /^\/api\/profiles\/([a-z0-9-]+)$/, (m, body) => {
  if (!db.prepare('SELECT 1 FROM profiles WHERE slug = ?').get(m[1])) throw new HttpError(404, 'Profil nicht gefunden.');
  db.prepare(`UPDATE profiles SET title = ?, specialty = ?, favorite = ?, motto = ?, bio = ?, updated_at = datetime('now') WHERE slug = ?`)
    .run(str(body.title, 80), str(body.specialty, 120), str(body.favorite, 120), str(body.motto, 160), str(body.bio, 2000), m[1]);
  return db.prepare('SELECT * FROM profiles WHERE slug = ?').get(m[1]);
});

route('GET', /^\/api\/norms$/, () =>
  db.prepare('SELECT * FROM norms ORDER BY number, part').all().map(normRow));

route('GET', /^\/api\/norms\/(\d+)$/, (m) => {
  const r = db.prepare('SELECT * FROM norms WHERE id = ?').get(Number(m[1]));
  if (!r) throw new HttpError(404, 'Norm nicht gefunden.');
  return normRow(r);
});

// Vorschau für den Generator: nächste freie Nummer / nächster freier Teil
route('GET', /^\/api\/next$/, (_m, _b, url) => {
  const partOf = Number(url.searchParams.get('part_of'));
  if (partOf) {
    if (!db.prepare('SELECT 1 FROM norms WHERE number = ?').get(partOf)) {
      throw new HttpError(404, `IBSO ${partOf} existiert noch nicht.`);
    }
    const part = nextFreePart(partOf);
    return { number: partOf, part, ibso_id: formatId(partOf, part) };
  }
  const code = Number(url.searchParams.get('series'));
  if (!getSeries(code)) throw new HttpError(404, 'Reihe nicht gefunden.');
  const number = nextFreeNumber(code);
  if (!number) throw new HttpError(409, `Reihe IBSO ${code} ist voll (99 Normen).`);
  return { number, part: 0, ibso_id: formatId(number, 0) };
});

route('POST', /^\/api\/norms$/, (_m, body) => {
  const fields = validateNormFields(body);
  const author = str(body.author, 60);
  let number, part = 0;

  db.exec('BEGIN IMMEDIATE');
  try {
    if (body.part_of) {
      // Neuer Teil einer bestehenden Norm, z. B. IBSO 1101-2
      number = Number(body.part_of);
      if (!db.prepare('SELECT 1 FROM norms WHERE number = ?').get(number)) {
        throw new HttpError(404, `IBSO ${number} existiert noch nicht.`);
      }
      part = nextFreePart(number);
    } else if (body.number) {
      // Wunschnummer
      number = Number(body.number);
      if (!Number.isInteger(number) || number % 100 === 0 || !getSeries(seriesOf(number))) {
        throw new HttpError(400, 'Wunschnummer muss in einer bestehenden Reihe liegen (z. B. 1105 in Reihe 1100).');
      }
      if (db.prepare('SELECT 1 FROM norms WHERE number = ?').get(number)) {
        throw new HttpError(409, `IBSO ${number} ist bereits vergeben.`);
      }
    } else {
      // Automatisch: nächste freie Nummer der Reihe
      const code = Number(body.series_code);
      if (!getSeries(code)) throw new HttpError(400, 'Bitte eine Normreihe wählen.');
      number = nextFreeNumber(code);
      if (!number) throw new HttpError(409, `Reihe IBSO ${code} ist voll.`);
    }
    const info = db.prepare(`
      INSERT INTO norms (number, part, series_code, title, blueprint_name, description, status, tags, created_by, updated_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(number, part, seriesOf(number), fields.title,
      fields.blueprint_name || `${formatId(number, part)} - ${fields.title}`, fields.description,
      fields.status, fields.tags, author, author);
    db.exec('COMMIT');
    return normRow(db.prepare('SELECT * FROM norms WHERE id = ?').get(info.lastInsertRowid));
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
});

route('PUT', /^\/api\/norms\/(\d+)$/, (m, body) => {
  const id = Number(m[1]);
  if (!db.prepare('SELECT 1 FROM norms WHERE id = ?').get(id)) throw new HttpError(404, 'Norm nicht gefunden.');
  const f = validateNormFields(body);
  db.prepare(`
    UPDATE norms SET title = ?, blueprint_name = ?, description = ?, status = ?, tags = ?,
      updated_by = ?, updated_at = datetime('now') WHERE id = ?
  `).run(f.title, f.blueprint_name, f.description, f.status, f.tags, str(body.author, 60), id);
  if (typeof body.created_by === 'string') {
    db.prepare('UPDATE norms SET created_by = ? WHERE id = ?').run(str(body.created_by, 60), id);
  }
  return normRow(db.prepare('SELECT * FROM norms WHERE id = ?').get(id));
});

route('DELETE', /^\/api\/norms\/(\d+)$/, (m) => {
  db.prepare('DELETE FROM norms WHERE id = ?').run(Number(m[1]));
  return { ok: true };
});

route('GET', /^\/api\/export$/, () => ({
  exported_at: new Date().toISOString(),
  groups: db.prepare('SELECT * FROM groups ORDER BY code').all(),
  profiles: db.prepare('SELECT * FROM profiles ORDER BY sort').all(),
  series: db.prepare('SELECT * FROM series ORDER BY code').all(),
  norms: db.prepare('SELECT * FROM norms ORDER BY number, part').all().map(normRow),
}));

// ---------- HTTP ----------
function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(a).digest();
  const hb = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(ha, hb);
}

function authorized(req) {
  if (!AUTH_USER || !AUTH_PASSWORD) return false;
  const h = req.headers.authorization || '';
  if (!h.startsWith('Basic ')) return false;
  const decoded = Buffer.from(h.slice(6), 'base64').toString('utf8');
  const i = decoded.indexOf(':');
  if (i < 0) return false;
  return safeEqual(decoded.slice(0, i), AUTH_USER) & safeEqual(decoded.slice(i + 1), AUTH_PASSWORD);
}

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'self'; font-src 'self'",
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, ...headers });
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
}

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp4': 'video/mp4', '.ico': 'image/x-icon',
};

// Videos mit Range-Anfragen ausliefern (Safari spielt sonst nicht ab, Chrome kann sonst nicht springen)
function serveVideo(req, res, file) {
  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) return send(res, 404, 'Not found');
    const base = { ...SECURITY_HEADERS, 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=86400' };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (!m) {
      res.writeHead(200, { ...base, 'Content-Length': st.size });
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(file).pipe(res);
    }
    let start = m[1] === '' ? st.size - Number(m[2]) : Number(m[1]);
    let end = m[1] !== '' && m[2] !== '' ? Number(m[2]) : st.size - 1;
    end = Math.min(end, st.size - 1);
    if (!(start >= 0) || start > end) {
      res.writeHead(416, { ...base, 'Content-Range': `bytes */${st.size}` });
      return res.end();
    }
    res.writeHead(206, { ...base, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': end - start + 1 });
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(file, { start, end }).pipe(res);
  });
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!file.startsWith(PUBLIC_DIR + path.sep)) return send(res, 403, 'Forbidden');
  if (path.extname(file) === '.mp4') return serveVideo(req, res, file);
  fs.readFile(file, (err, data) => {
    if (err) {
      // SPA-Fallback
      return fs.readFile(path.join(PUBLIC_DIR, 'index.html'), (e2, html) =>
        e2 ? send(res, 404, 'Not found') : send(res, 200, html, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' }));
    }
    const ext = path.extname(file);
    const cache = ext === '.woff2' ? 'public, max-age=31536000, immutable'
      : ['.jpg', '.webp', '.png', '.mp4'].includes(ext) ? 'public, max-age=86400' : 'no-cache';
    send(res, 200, data, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': cache });
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 256 * 1024) { reject(new HttpError(413, 'Anfrage zu groß.')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(new HttpError(400, 'Ungültiges JSON.')); }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/healthz') return send(res, 200, 'ok', { 'Content-Type': 'text/plain' });

  if (!authorized(req)) {
    return send(res, 401, 'Zugang nur für IBSO-Mitglieder.', {
      'WWW-Authenticate': 'Basic realm="IBSO", charset="UTF-8"',
      'Content-Type': 'text/plain; charset=utf-8',
    });
  }

  if (!url.pathname.startsWith('/api/')) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed');
    return serveStatic(req, res, url.pathname);
  }

  const r = routes.find(x => x.method === req.method && x.pattern.test(url.pathname));
  if (!r) return sendJson(res, 404, { error: 'Unbekannter Endpunkt.' });
  try {
    const body = ['POST', 'PUT'].includes(req.method) ? await readBody(req) : {};
    const result = r.handler(url.pathname.match(r.pattern), body, url);
    if (url.pathname === '/api/export') {
      const date = new Date().toISOString().slice(0, 10);
      return send(res, 200, JSON.stringify(result, null, 2), {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Disposition': `attachment; filename="ibso-export-${date}.json"`,
      });
    }
    sendJson(res, req.method === 'POST' ? 201 : 200, result);
  } catch (e) {
    if (e instanceof HttpError) return sendJson(res, e.status, { error: e.message });
    if (String(e.message).includes('UNIQUE')) return sendJson(res, 409, { error: 'Diese Nummer ist bereits vergeben.' });
    console.error(e);
    sendJson(res, 500, { error: 'Interner Fehler.' });
  }
});

server.listen(PORT, () => console.log(`[ibso] läuft auf Port ${PORT}, Daten in ${DATA_DIR}`));

const shutdown = () => { server.close(); try { db.close(); } catch {} process.exit(0); };
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
