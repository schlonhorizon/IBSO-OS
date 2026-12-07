# IBSO-OS – Architektur

Verbindliche technische Grundlage für alle Arbeitspakete. Wer davon abweichen will, schlägt die Änderung im Pull Request vor und passt dieses Dokument mit an.

## 1. Ziel

IBSO-OS ist die Web-App der IBSO (Intergalaktische Baustandard Organisation), einer Satisfactory-Spielergruppe von fünf Leuten. Sie ist aufgebaut wie ein kleines Betriebssystem: Boot, Profilauswahl mit PIN, dann eine Shell, in der Module als „Apps“ laufen (Normen, Team, Tafeln, später Feed, Shop, Gebäude, Fabrikplaner, Stadtkarte).

Grundsätze:

- **Ein Look für alles.** Module bauen ihre Oberfläche nur aus den gemeinsamen Bausteinen (`apps/web/src/ui`). Farben, Schriften und Abstände kommen nur aus den Design-Tokens.
- **Module sind getrennt.** Ein Modul ist ein Ordner im Web und einer im Server. Module importieren nichts voneinander.
- **Alles hängt an einem Profil.** Jede Aktion hat einen angemeldeten Urheber und wird als Ereignis gespeichert.
- **Klein betreiben.** Ein Container, eine SQLite-Datei, ein Volume. Keine weiteren Dienste.

## 2. Stack

| Bereich | Wahl |
| --- | --- |
| Laufzeit | Node.js 22 LTS |
| Paketverwaltung | pnpm Workspaces (Monorepo) |
| Sprache | TypeScript, `strict` überall |
| Oberfläche | React mit Vite, React Router, TanStack Query |
| Styling | Tailwind CSS (v4) mit den IBSO-Tokens als Theme; Bausteine auf Basis von shadcn/ui (Radix), im IBSO-Look umgestylt |
| Server | Hono auf `@hono/node-server` |
| Validierung | Zod; Schemas in `packages/shared`, von Server und Oberfläche genutzt |
| Datenbank | SQLite (Datei auf dem Volume) mit `better-sqlite3`, Drizzle ORM, Migrationen mit `drizzle-kit` |
| Tests | Vitest (Server und Logik), Playwright für wenige Durchklick-Tests |
| Codestil | Biome (Lint und Format) |
| CI | GitHub Actions |
| Deployment | Dockerfile → Coolify, Auto-Deploy von `main` |

Versionen: jeweils die aktuelle stabile Version beim Einrichten, festgeschrieben über `pnpm-lock.yaml`. Neue Abhängigkeiten nur mit Begründung im Pull Request.

## 3. Repo-Struktur

```
ibso-os/
├─ apps/
│  ├─ web/                      React-Oberfläche (Vite)
│  │  ├─ public/                Schriften, Video, Team-Fotos, Favicon
│  │  └─ src/
│  │     ├─ core/               Shell, Boot, Anmeldung, Router, API-Client, Sitzung, Meldungen
│  │     ├─ ui/                 Bausteine (Button, Card, Tile, Dialog, Toast, PinPad, Avatar, Badge, …)
│  │     ├─ styles/             tokens.css (Design-Tokens), globale Basis
│  │     └─ modules/
│  │        ├─ normen/          index.ts (Manifest), routes, components, api
│  │        ├─ team/
│  │        └─ tafeln/
│  └─ server/                   Hono-API
│     └─ src/
│        ├─ core/               App-Aufbau, Auth-Middleware, Sitzungen, Ereignisse, Fehler, Backups
│        ├─ db/                 Drizzle-Client, Kern-Schema, migrations/, import/
│        └─ modules/
│           └─ <modul>/         index.ts (Manifest), routes.ts, service.ts, schema.ts, *.test.ts
├─ packages/
│  └─ shared/                   Zod-Schemas und Typen je Modul (src/<modul>.ts)
├─ legacy/                      alte Seite, nur Referenz (wird nach dem Umschalten gelöscht)
├─ docs/ARCHITECTURE.md
├─ AGENTS.md
├─ Dockerfile
└─ .github/workflows/ci.yml
```

## 4. Laufzeit und Deployment

- Ein Container. Der Server liefert `/api/*`, `/healthz` und die gebaute Oberfläche aus (SPA-Fallback auf `index.html`).
- Echte Pfade statt Hash-Routing: `/`, `/verzeichnis`, `/neu`, `/norm/:id`, `/team`, `/profil/:slug`, `/ui`.
- Dockerfile mehrstufig: Build mit pnpm, Laufzeit-Image `node:22-bookworm-slim` (wegen `better-sqlite3`), nur Server-Build, Web-Build und Migrationen im Endbild. `VOLUME /data`, `HEALTHCHECK` auf `/healthz`.
- Umgebungsvariablen:

| Variable | Zweck |
| --- | --- |
| `PORT` | Standard `3000` |
| `DATA_DIR` | Standard `/data`; Datenbank `ibso.db`, `backups/`, später `media/` |
| `SESSION_SECRET` | Zufallswert zum Signieren der Sitzungs-Cookies |
| `TEMP_BASIC_AUTH_USER`, `TEMP_BASIC_AUTH_PASSWORD` | Vorübergehender Schutz von `ibso-next`, bis die PIN-Anmeldung live ist. Sind sie leer, ist der Schutz aus. |

- Coolify: Application `ibso-next` im Projekt „IBSO“, Domain `ibso-next.mainforge.cloud`, Persistent Storage `/data`, Health Check `/healthz`, Auto-Deploy bei Push auf `main`.

## 5. Datenbank

- SQLite im WAL-Modus unter `$DATA_DIR/ibso.db`.
- Schema mit Drizzle; jedes Modul definiert seine Tabellen in `modules/<modul>/schema.ts`, der Kern in `db/schema.ts`. `drizzle-kit generate` erzeugt Migrationen nach `apps/server/src/db/migrations`.
- Beim Start: erst Backup, dann ausstehende Migrationen, dann Server starten.
- Backups: `VACUUM INTO $DATA_DIR/backups/ibso-<Datum>.db` täglich und vor jeder Migration, 14 Tage aufbewahren.
- **Regel für parallele Arbeit:** höchstens eine Migration pro Pull Request. Vor dem Merge auf den aktuellen `main` rebasen und die Migration neu erzeugen.
- Zeitstempel als ISO-Text in UTC. Primärschlüssel: Ganzzahlen; Profile haben zusätzlich einen festen `slug`.

### Kern-Tabellen

| Tabelle | Inhalt |
| --- | --- |
| `profiles` | `id`, `slug`, `name`, `photo`, `is_admin`, `is_fun`, `can_login`, `pin_hash`, `pin_must_change`, `failed_attempts`, `locked_until`, `created_at` |
| `sessions` | `id` (zufällig), `profile_id`, `created_at`, `expires_at`, `last_seen_at`, `user_agent` |
| `events` | `id`, `type`, `actor_id`, `subject_type`, `subject_id`, `data` (JSON), `created_at` |

Modul-Tabellen (Plan): Normen `groups`, `series`, `norms`; Team `profile_details` (Akte, 1:1 zu `profiles`); später Coins `ledger`, Shop `shop_items`, `inventory`; Feed `posts`, `reactions`, `mentions`; Medien `media_files`; Gebäude `buildings`; Planer `game_progress`. Fremdschlüssel aus Modulen zeigen nur auf Kern-Tabellen oder auf Tabellen desselben Moduls.

## 6. Module

Ein Modul besteht aus:

- **Server-Manifest** `apps/server/src/modules/<id>/index.ts`: `id`, Hono-Router (wird unter `/api/<id>` eingehängt), Ereignis-Abonnements.
- **Web-Manifest** `apps/web/src/modules/<id>/index.ts`: `id`, `title`, `icon`, Routen, optional Menüeintrag `{ label, order }`.
- **Schemas** in `packages/shared/src/<id>.ts`.

Die Shell registriert alle Manifeste aus einer zentralen Liste (`modules.ts` in Web und Server). Ein neues Modul = neuer Ordner + ein Eintrag in dieser Liste.

Regeln:

- Module importieren nur aus `core`, `ui`, `styles` und `packages/shared`, nie aus anderen Modulen.
- Daten eines anderen Moduls holt man über dessen API oder reagiert auf seine Ereignisse.

## 7. Ereignisse

`core/events.ts` stellt `emit(type, { actorId, subjectType, subjectId, data })` bereit. Das Ereignis wird gespeichert, danach rufen sich die Abonnenten anderer Module auf (im selben Prozess).

Namensschema: `<objekt>.<verb>` in englischer Kleinschreibung, z. B. `norm.created`, `norm.updated`, `norm.status_changed`, `series.created`, `profile.updated`, `session.started`, `tafel.viewed`. Neue Typen werden in `packages/shared/src/events.ts` als Union-Typ gepflegt.

Wofür: Coins (Buchungen auf Ereignisse), Feed (automatische Beiträge), Abzeichen, „Mitarbeiter des Monats“, Daten-Tafeln, Statistiken.

## 8. API-Konventionen

- REST mit JSON unter `/api/<modul>/…`. Eingaben werden mit dem Zod-Schema aus `shared` geprüft (`@hono/zod-validator`).
- Fehlerform: `{ "error": { "code": "norm_not_found", "message": "Norm nicht gefunden." } }`, Meldung auf Deutsch.
- Die Oberfläche ruft die API typsicher über den Hono-Client auf (`hc<AppType>`).
- Alle Routen außer `/api/auth/*` und `/healthz` verlangen eine Sitzung. Die Auth-Middleware legt das Profil unter `c.var.profile` ab.
- Jede Route hat mindestens einen Test.

## 9. Anmeldung

- Boot (ca. 3 s, überspringbar, einmal pro Sitzung, aus bei „Bewegung reduzieren“) → Profilauswahl → PIN-Pad mit 4 Stellen.
- PIN-Hash mit `scrypt` aus `node:crypto`, eigenes Salz pro Profil.
- 5 Fehlversuche → Profil 5 Minuten gesperrt. Jeder Versuch wird als Ereignis protokolliert.
- Sitzung: zufällige ID im Cookie `ibso_session` (`HttpOnly`, `Secure`, `SameSite=Lax`), 30 Tage, wird bei Nutzung verlängert.
- Start-PINs vergibt der Admin; `pin_must_change` erzwingt beim ersten Anmelden eine eigene PIN.
- „Kollegen einstellen“: nur angemeldet; Name, Foto mit Zuschnitt (quadratisch, 600 × 600), Start-PIN.
- Admin kann PINs zurücksetzen und Sperren aufheben.
- Rudolf der Schneemann (`is_fun`, `can_login = false`) erscheint nicht in der Profilauswahl, bleibt aber als Autor wählbar.

## 10. Design-System

### Haltung

Swiss Design mit Satisfactory-Farben: Raster, klare Typografie, harte Kanten, kräftige Ränder, viel Schwarz/Weiß/Anthrazit, Orange als Signal. Die Oberfläche wirkt wie ein technisches Normblatt, nicht wie eine Werbeseite. Laut und verspielt dürfen nur die ausgewiesenen Ausnahmen sein (siehe unten).

Quelle für Farben, Schriften und Ränder ist `legacy/public/app.css`. Die **Leucht-Effekte der alten Seite werden nicht übernommen.** Daraus entsteht `apps/web/src/styles/tokens.css` mit CSS-Variablen für Hell und Dunkel (`[data-theme]` auf `<html>`), die Tailwind als Theme nutzt. Jeder Effekt hängt an einem Token, damit sich der Look später an einer Stelle ändern lässt.

### Grundwerte

- **Farben:** Orange `#FF6600` (Signal: Hauptaktion, aktive Navigation, Markierungen), Blau `#00A0FF` (Links, Fokus, Hinweise), Schwarz `#0D0E0F`, Weiß `#F5F5F2`, Anthrazit `#383E42`, dazu die Flächen- und Textwerte für beide Modi aus der alten CSS. Orange sparsam einsetzen: höchstens eine orange Hauptaktion pro Ansicht.
- **Schriften** (lokal, keine CDNs): Archivo variabel. Überschriften breit (`font-stretch` 110–125 %) und fett (800–900), oft in Versalien; Fließtext Archivo in normaler Breite, 400/500, 16 px, Zeilenhöhe 1.5. IBM Plex Mono für IDs, Nummern, Kennzahlen, Labels und Systemtexte. Open Sans nur auf Werbetafeln.
- **Form:** eckig, kein Radius. Ränder 3 px (`--border`), feine Linien 1 px. Tiefe entsteht durch Ränder und Farbflächen, nicht durch Schatten.
- **Raster:** 12 Spalten, Abstände in 8-px-Schritten über Tokens, linksbündig. Hierarchie über Größe, Gewicht und Weißraum.
- **Struktur-Elemente aus dem Spiel:** die Linie unter dem Kopf als flache orange Linie (3 px), das Fachwerk-Muster (`truss.svg`) dezent im Hintergrund von Kopf und Hero, das Hero-Video auf der Normtafel.

### Nicht verwenden (außerhalb der Ausnahmen)

- Glow, Neon-Leuchten, `text-shadow`, weiche oder farbige `box-shadow`
- Farbverläufe auf Flächen, Text oder Rändern (einzige Ausnahme: die Abdunklung über dem Hero-Video für die Lesbarkeit)
- Glassmorphism, `backdrop-filter`, Unschärfe, halbtransparente Karten
- Runde Ecken, Pillen-Buttons, Kreise um Icons
- Hover mit Vergrößern, Anheben oder Wackeln; Einblend-Animationen beim Scrollen
- Emojis als Icons oder Deko, Funken-/„KI“-Symbole. Icons: ein einziges Linien-Set (lucide, kommt mit shadcn/ui), einfarbig, nur wo es das Erkennen beschleunigt
- Die typischen Baukasten-Muster: drei gleiche Karten mit Icon, Überschrift, Satz; zentrierte Hero-Blöcke mit Slogan; Badges und Chips an allem
- Werbe- und KI-Floskeln in Texten („Entdecke …“, „nahtlos“, „Willkommen bei …“, „Los geht’s!“). Texte sind sachlich im Ton einer Behörde, gern trocken-komisch, immer konkret

### Bewegung

- Normale Oberfläche: nur funktionale Übergänge (Zustandswechsel, Öffnen/Schließen), 120–200 ms, über die Tokens `--dur-fast`, `--dur`, `--ease`. Hover ändert Farbe oder Rand, nicht die Position.
- `prefers-reduced-motion`: alle Animationen aus, auch in den Ausnahmen; es bleibt ein ruhiger Standzustand.

### Ausnahmen: hier darf es laut sein

- **Boot-Sequenz** (#4): darf richtig etwas hermachen, z. B. Logo baut sich aus Fachwerk-Linien auf, Systemmeldungen tickern, Flackern, Scanlinien, Leuchten. Überspringbar, einmal pro Sitzung.
- **PIN-Pad** (#4): deutliches Feedback bei falscher und richtiger PIN.
- **Mainframe-Anzeige** (#3): eine kleine, dauerhafte Anzeige in einer Ecke, dass man mit den IBSO-Mainframes verbunden ist (z. B. `MAINFRAME FFM-01 · VERBUNDEN · 23 ms` mit laufendem Datenpuls). Sie zeigt echte Werte: Antwortzeit von `/api/ping` und bei Verbindungsverlust `VERBINDUNG GETRENNT`. Klein, unaufdringlich, nicht klickbar oder mit einem kleinen Status-Popover.
- **Werbetafeln** (#7): eigene Welt mit festen Bildschirmfarben, gleich in beiden Modi. Hier sind Glow, Verläufe, Flackern, bewegte Hintergründe und schrille Gestaltung ausdrücklich erlaubt. Die Effekte stecken in eigenen Tokens mit Präfix `--tafel-` und gelten nur innerhalb der Tafeln. Der Schalter „Werbung“ bleibt: Tafeln lassen sich jederzeit abschalten.
- Weitere kleine Gimmicks im selben Geist (Systemmeldungen, Stempel, Stempelgeräusche ohne Ton) sind willkommen, wenn sie an einer Stelle bleiben und die Arbeit nicht stören. Neue Ausnahmen werden hier eingetragen.

### Bausteine und Prüfung

- Bausteine liegen in `ui/`, jeder mit Varianten für beide Modi. Neue Bausteine erscheinen auf der Seite `/ui`.
- Elemente mit wechselndem Zustand (Schalter, Status-Anzeigen, aktive Navigation) haben eine feste Breite; nichts in der Kopfleiste darf beim Umschalten springen. `scrollbar-gutter: stable` auf `html`.
- Kontrast mindestens 4.5:1 in beiden Modi.
- Keine werbetypischen Namen in Klassen, Dateien, IDs oder aria-labels (`ad`, `ads`, `advert`, `banner`, „Werbung“): Werbeblocker blenden solche Elemente aus. Intern heißt alles `tafel…`.
- Biome-Regel oder Test, der in `apps/web/src` außerhalb von `modules/tafeln` und den Boot-/PIN-Dateien `text-shadow`, `backdrop-filter`, `gradient` und `rounded-` findet und meldet.

## 11. Sicherheit

- Content-Security-Policy streng: `default-src 'self'`, keine Inline-Skripte, keine externen Quellen.
- Keine Geheimnisse im Repo. PINs, Start-PINs und `SESSION_SECRET` nur in Coolify oder persönlich übergeben.
- Uploads (später): Größenlimits, Typprüfung anhand des Inhalts, Speicherung außerhalb des Web-Roots.

## 12. Qualität und CI

`.github/workflows/ci.yml` läuft bei jedem Pull Request und Push auf `main`:

1. `pnpm install --frozen-lockfile`
2. `pnpm biome check`
3. `pnpm -r typecheck`
4. `pnpm -r test`
5. `pnpm -r build`

`main` ist geschützt: Merge nur per Pull Request mit grüner CI, Squash-Merge.

## 13. Datenübernahme

Die alte Seite exportiert unter `/api/export` (Browser-Passwort nötig) ein JSON:

```json
{ "exported_at": "…", "groups": [], "profiles": [], "series": [], "norms": [] }
```

Das Import-Skript (`apps/server/src/db/import/`) liest diese Datei, leert die Modul-Tabellen und importiert neu. Es lässt sich beliebig oft ausführen. Autorennamen (`created_by`, `updated_by`) werden Profilen zugeordnet (Groß-/Kleinschreibung egal), nicht zuordenbare Namen werden aufgelistet.

## 14. Umschalten

Siehe Bauplan im Backlog-Dokument. Kurz: letzter Export → Import auf `ibso-next` → in Coolify die Domains tauschen (`ibso.mainforge.cloud` ↔ `ibso-alt.mainforge.cloud`) → prüfen → bei Problemen zurücktauschen.
