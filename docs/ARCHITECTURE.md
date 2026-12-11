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
| `DATA_DIR` | Standard `/data`, bei `pnpm dev` `apps/server/data`; Datenbank `ibso.db`, `backups/`, später `media/` |
| `SESSION_SECRET` | Zufallswert mit mindestens 32 Byte zum Signieren der Sitzungs-Cookies. In Produktion erforderlich, lokal ohne Angabe pro Serverstart erzeugt. |
| `BASIC_AUTH_USER` | Gemeinsamer Benutzername für das Browser-Passwort. In Produktion Pflicht. |
| `BASIC_AUTH_PASSWORD` | Gemeinsames Browser-Passwort. In Produktion Pflicht. |

- Der Server startet in Produktion nur mit beiden Basic-Auth-Variablen. In Entwicklung und Tests ist der Schutz optional. Bei nur einer gesetzten Variable warnt der Server und lässt den Schutz aus.
- Coolify: Application `ibso-next` im Projekt „IBSO“, Domain `ibso-os.mainforge.cloud`, Persistent Storage `/data`, Health Check `/healthz`, Auto-Deploy bei Push auf `main`.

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
| `profile_photos` | `profile_id`, `jpeg` für neu zugeschnittene Profilfotos |
| `sessions` | `id` (zufällig), `profile_id`, `created_at`, `expires_at`, `last_seen_at`, `user_agent` |
| `events` | `id`, `type`, `actor_id`, `subject_type`, `subject_id`, `data` (JSON), `created_at` |

Modul-Tabellen (Plan): Normen `groups`, `series`, `norms`, `normen_meta` (Seed-Zustand; ohne Status: jede eingetragene Norm ist gültig); Team `profile_details` (Akte, 1:1 zu `profiles`); später Coins `ledger`, Shop `shop_items`, `inventory`; Feed `posts`, `reactions`, `mentions`; Medien `media_files`; Gebäude `buildings`; Planer `game_progress`, `plans`, `planer_save_state`; Spielstand `spielstand_saves`; Werke `werke` (Titelbild als generierter Dateiname unter `$DATA_DIR/media/werke/`, Inhaltsprüfung auf JPEG/PNG/WebP, 5 MB; Strom in MW als Spalten), `werk_positions` (Rohstoff-Eingänge und Ausgänge samt Nebenprodukt und Reserve, Produkt als Schlüssel der Spieldaten) und `werk_deliveries` (Lieferung von Werk zu Werk, Selbstbelieferung per `CHECK` verboten). Die Kapazitätsberechnung (`GET /api/werke/kapazitaet`) ist eine reine Funktion im Werke-Servermodul. Ein Werk hat den Rezept-Modus `simple` (Positionen von Hand) oder `plan` (Detailplanung aus dem Fabrikplaner): `recipe_mode`, `plan_id` (bewusst ohne Fremdschlüssel, der Plan liegt im Planer-Modul), `plan_title`, `plan_summary` (JSON der Stufen) und `plan_synced_at`. `PUT /api/werke/:id/plan` ersetzt Positionen, Strom und die vom Werk bezogenen Lieferungen in einer Transaktion und gibt Kapazitätswarnungen zurück, `DELETE /api/werke/:id/plan` löst die Verknüpfung und lässt die Positionen als einfaches Rezept stehen. Im Modus `plan` sperrt der Server die Handpflege von Positionen, Strom und Lieferungen (409 `plan_mode`). Fremdschlüssel aus Modulen zeigen nur auf Kern-Tabellen oder auf Tabellen desselben Moduls.

## 6. Module

Ein Modul besteht aus:

- **Server-Manifest** `apps/server/src/modules/<id>/index.ts`: `id`, Hono-Router (wird unter `/api/<id>` eingehängt), Ereignis-Abonnements, optionaler `seed`-Hook (`seed?: (db) => void`, wird beim Datenbankstart nach den Migrationen ausgeführt und muss selbst idempotent und einmalig abgesichert sein).
- **Web-Manifest** `apps/web/src/modules/<id>/index.ts`: `id`, `title`, `icon`, Routen, optional Menüeintrag über `nav: { label, order, to?, end?, accent? }` oder `menu: { label, order }` (optional mit eigener Menükopf-Komponente `menuComponent`) oder mehrere Einträge über `menuItems: [{ to?, label, order, end?, accent?, position?, icon?, items? }]`. Ein Eintrag mit `items: [{ to, label, end?, icon? }]` wird als Dropdown-Gruppe gerendert; `group: "<id>"` (an `nav`, `menu` oder einem `menuItems`-Eintrag) fasst alle Einträge mit gleicher Id zu einem Dropdown am Ende der linken Reihe zusammen (Beschriftung aus `NAV_GROUP_LABELS` in `core/shell.tsx`, derzeit `members` = „Mitglieder“ mit Team, Rangliste, Shop; `core` kennt keine Modul-Pfade); `nav.logo` setzt ein kleines dekoratives Symbol vor die Beschriftung (Feed: `ui/feed-logo.tsx`); `position: "right"` pinnt einen Eintrag rechts in die Menüleiste (und hält ihn auch auf dem Handy sichtbar). Ein Modul kann sein `shell.headerControl` mit `headerControlAlwaysVisible: true` auf allen Bildschirmgrößen in der Systemleiste halten. Diesen Slot nutzt die Coin-Anzeige für Kontostand und Dienstzeitfortschritt. Die Shell sortiert alle Einträge nach `order` und nutzt dieselben Manifeste für die Hauptnavigation in der Kopfleiste sowie die App-Übersicht (Kacheln mit `icon` und Name, Untereinträge aus `items` abgeflacht). System-Links wie „Bausteine“ (`/ui`) stehen im Footer.
- **Anlege-Einträge** (optional) `create: [{ label, to, order, icon? }]` im Web-Manifest füllen das Menü „+ Neu“ in der Kopfzeile (`core/create-menu.tsx`, sortiert nach `order`; derzeit Norm 10, Plan 20, Werk 30, Beitrag 40). Das Ziel ist die Seite des Moduls mit `?neu=1`; die Seite wertet den Parameter mit `useCreateIntent` (`core/create-intent.ts`) aus und entfernt ihn danach aus der Adresse (Normen: Generator frisch, Planer: leerer Rechner, Werke: Anlege-Dialog, Feed: Eingabefeld fokussiert). Der Kern kennt keine Modulpfade.
- **Hub-Beitrag** (optional) `hub: { hero?, widget?, widgetOrder?, widgetSize?, tileMetric?, tile? }` im Web-Manifest, siehe „Startseite (Hub)“.
- **Schemas** in `packages/shared/src/<id>.ts`.

Die Shell registriert alle Manifeste aus einer zentralen Liste (`modules.ts` in Web und Server). Ein neues Modul = neuer Ordner + ein Eintrag in dieser Liste.

Regeln:

- Module importieren nur aus `core`, `ui`, `styles` und `packages/shared`, nie aus anderen Modulen.
- Daten eines anderen Moduls holt man über dessen API oder reagiert auf seine Ereignisse.

### Startseite (Hub)

`/` gehört dem Kern (`core/hub.tsx`), kein Modul belegt diese Route. Der Hub zeigt oben eine kleine orange Mono-Zeile „Lagebericht vom <Datum>“ (Datum in einem `<time>`-Element) und als Überschrift (`<h1>`) die Begrüßung nach lokaler Browser-Zeit: „Guten Morgen“ (05:00 bis 10:59), „Guten Tag“ (11:00 bis 17:59) oder „Guten Abend“ (18:00 bis 04:59), gefolgt von „, <Profilname>“ (ohne Namen nur der Gruß; reine Funktion `greetingFor` in `core/greeting.ts`). Eine Mainframe-Zeile gibt es im Hub nicht; die Anzeige bleibt in der Kopfleiste. Darunter stehen ab `lg` zwei Spalten: links eine kompakte Kachel je Modul mit Navigationseintrag (Icon neben Titel und Kennzahl, Link auf den ersten Navigationspunkt des Moduls, Reihenfolge wie in der Navigation, auf dem Handy zwei Spalten), rechts eine schmale Spalte (22 bis 26 rem) mit den Widgets der Größe `side`. Unter `lg` folgen die Seitenspalten-Widgets direkt unter den Apps. Danach kommt das Widget-Raster. Das Normen-Board liegt deshalb unter `/normen` („Normtafel“); alte Lesezeichen auf `/` landen auf dem Hub.

Module melden sich über das optionale Manifest-Feld an, der Kern kennt keine Modul-Pfade und rendert nur, was angemeldet ist:

```ts
hub?: {
  hero?: ComponentType;          // Kopf über dem ganzen Hub (volle Breite, genau einer)
  widget?: ComponentType;        // Panel im Raster unter den Kacheln (darf lazy sein)
  widgetOrder?: number;          // aufsteigend sortiert, Standard 100
  widgetSize?: "normal" | "wide" | "side"; // „wide“ belegt die ganze Rasterzeile, „side“ steht ab lg in der schmalen Spalte neben den Apps
  tileMetric?: ComponentType;    // kleine Kennzahl in der App-Kachel, z. B. „4 in Betrieb“
  tile?: { to: string; order: number }; // Kachel für ein Modul ohne Navigationseintrag
}
```

- Der Kern rendert genau einen `hero` (den ersten angemeldeten in der Modulreihenfolge) in voller Breite über Begrüßung und Kacheln (`pickHubHero`, eigene Suspense- und Error-Boundary: fällt der Kopf aus, bleibt der Hub ohne Lücke stehen). Das Modul `normen` meldet dort den Video-Kopf (`modules/normen/components/hero.tsx`: Video, Poster, Foto-Rückfall, Abdunklung, `prefers-reduced-motion` und Video-Fehler zeigen das Standbild) mit den Knöpfen „+ Neue Norm“ (`/neu`) und „+ Neue Hauptgruppe“ (`/normen?hauptgruppe=neu`). Die Normtafel wertet `hauptgruppe=neu` aus, öffnet den Dialog und entfernt den Parameter aus der Adresse; `/normen` selbst zeigt nur eine schlichte Kopfzeile ohne Video.
- `widgetSize: "side"` stellt ein Widget in die schmale Seitenspalte neben den App-Kacheln; das Modul `feed` meldet so den „Funkverkehr“ (Liste und Schnell-Eingabe laufen in schmaler Breite ohne seitliches Scrollen). Seitenspalten-Widgets erscheinen nicht noch einmal im Raster darunter. Test: `core/hub.test.tsx`, `e2e/hub.spec.ts`.
- Widgets und Kennzahlen sind Komponenten ohne Props. Sie holen ihre Daten selbst über die HTTP-API ihres Moduls (TanStack Query) und bauen ihre Oberfläche aus `ui` und Tokens.
- `tile` gibt einem Modul ohne `nav`/`menu`/`menuItems` trotzdem eine App-Kachel (Link `to`, `order` auf der Skala von `nav.order`, die Kachel wird zwischen die Navigations-Kacheln einsortiert). Module mit Navigationseintrag behalten ihre Kachel, `tile` gilt dort nicht; die Hauptnavigation ändert sich nicht. Das Modul `feed` nutzt es (`/feed`, `order: 1.5`, direkt nach Normensystem, mit der Kennzahl „<n> ungelesene Beiträge“ bzw. „Keine neuen Beiträge“); Tafeln melden keine Kachel. Test: `core/hub.test.tsx`.
- Jedes Widget und jede Kennzahl hat eigenen Ladezustand (`Suspense`, „<Modul> wird geladen …“) und eine eigene Error-Boundary: Wirft ein Widget, zeigt nur dessen Platz „Widget nicht verfügbar“ mit „Widget neu laden“, der Rest des Hubs bleibt. Eine fehlerhafte Kennzahl zeigt „Kennzahl nicht verfügbar“, die Kachel bleibt ein Link.
- Ohne angemeldete Widgets entfällt der Bereich „Meldungen der Apps“ ganz. Module ohne Navigationseintrag bekommen keine Kachel.
- Das Modul `normen` meldet außerdem Widget (fünf zuletzt angelegte Normen mit Kennung, Titel, Datum und Link; „Norm des Tages“: aus der Tageszahl des lokalen Kalendertags und der nach ID sortierten Normliste abgeleitet, also für alle am selben Tag gleich) und Kachel-Kennzahl (Anzahl Normen) an, Daten aus `/api/normen/norms`.
- Das Modul `coins` meldet Widget (Kontostand, Mini-Rangliste nach verdienten Coins, eigenes Profil hervorgehoben, Links auf Rangliste und Shop) und Kachel-Kennzahl (eigener Kontostand) an. Die Mechanik ist in `core/hub.test.tsx` mit Testmanifesten (Widget, Kennzahl, werfendes Widget, träges Widget) abgesichert.
- Das Modul `werke` meldet Widget (überbuchte Produkte und Reserve-Eingriffe mit Warnfarbe, die drei größten freien Kapazitäten, Strombilanz erzeugt/verbraucht/frei, ohne Probleme „Keine Engpässe gemeldet.“, Link auf die Kapazitätsansicht) und Kachel-Kennzahl („<n> in Betrieb“) an. Daten: `GET /api/werke/kapazitaet` (ohne geplante Werke, wie die Ansicht) und die Werkeliste; `werke/hub.test.tsx` vergleicht die Werte mit der Kapazitätsansicht.

### Spielstand und Fabrikplaner

Beide Web-Module nutzen die Mehrfachauswahl und den Browser-Worker in `apps/web/src/core/savegame`. Die Module reichen den typisierten Aufruf von `POST /api/spielstand/saves` an die gemeinsame Komponente weiter. Der Worker liest jede Datei in einem Durchlauf, verarbeitet Dateien nacheinander und übergibt den SHA-256-Hash, Kopfdaten, Fortschritt und zusammengefasste Statistiken nach `packages/shared/src/savegame.ts`. Die Rohdatei bleibt im Browser. Konto-Schlüssel bestehen aus dem Hash von Plattform und Konto-ID.

Das Archiv speichert jeden unterschiedlichen Hash und listet die Einträge nach Speicherzeitpunkt. Ein wiederholter Upload liefert `409 duplicate_save`. Bei migrierten Einträgen sind Hash und Statistik leer. Löschen erfordert ein Admin-Profil mit eigener PIN.

Upload, `spielstand.save_uploaded` und die Reaktion des Planers laufen synchron in einer SQLite-Transaktion. Der Planer übernimmt nur neuere Speicherzeitpunkte und hält seine eigene Snapshot-Kopie samt Archiv-ID in `planer_save_state`. `POST /api/planer/progress/reconcile` wendet diese Kopie erneut an. Beide Vorgänge ersetzen ausschließlich Spielstand-Fortschritt und erhalten manuelle Einstellungen. Ein Löschen im Archiv protokolliert `spielstand.save_deleted`. Die Planer-Kopie hat keinen Fremdschlüssel zum Archiv.

### Fabrikplaner und Werksregister

Der Planer kennt das Werksregister nur über dessen HTTP-API, es gibt keine Querimporte. `/planer?werk=<id>` öffnet den Planer im Werk-Kontext mit Hinweisleiste „Planung für Werk …“, `&plan=<planId>` lädt die angehängte Planung. „Im Werk speichern“ legt den Plan an (`POST /api/planer/plans`) oder ändert ihn (`PUT /api/planer/plans/:id`, nur Ersteller oder Verwaltung; bei fremden Plänen legt der Planer eine eigene Kopie an) und überträgt ihn danach per `PUT /api/werke/:id/plan`. Die Übersetzung steckt in `apps/web/src/modules/planer/werk-transfer.ts`: Stufen je Maschine, Rezept und Takt, Rohstoffe und vorhandene Inputs als Eingänge, die genutzte Menge der Werk-Eingänge als Lieferungen, Ausstoß und nicht weiterverwendete Nebenprodukte als Ausgänge, höchster Stromverbrauch der Spanne; die Stromerzeugung des Werks bleibt unverändert. Ohne Kontext hängt „An Werk hängen“ (Reiter Pläne) einen gespeicherten Plan an ein neues Werk (`POST /api/werke`) oder an ein bestehendes, nach Rückfrage, wenn es schon eine Planung oder ein einfaches Rezept hat. Löschen einer angehängten Planung fragt nach und löst vorher die Verknüpfung (`DELETE /api/werke/:id/plan`).

## 7. Ereignisse

`core/events.ts` bindet `emit(type, { actorId, subjectType, subjectId, data })` an die Datenbank. Modul-Routen greifen über `c.var.emit` darauf zu. Das Ereignis wird gespeichert, danach ruft der Server die Abonnenten aus den Modul-Manifesten im selben Prozess auf.

Vor einem Spielstand-Reset sichert der Kern die Datenbank mit `createBackup`. Das Ereignis `admin.reset_requested` hält den Bereich und den Sicherungspfad fest. Seine Abonnenten laufen synchron mit dem Protokolleintrag in einer SQLite-Transaktion. Coins, Feed und Werke reagieren jeweils auf ihren eigenen Bereich sowie auf `all`, Normen ausschließlich auf `norms`. Das Werksregister löscht Werke, Rezept-Positionen und Lieferungen in der Transaktion; die Titelbilder unter `media/werke/` gehen unmittelbar nach deren Abschluss weg und nur, wenn kein Werk mehr existiert. Den Startsaldo legt `coinRules.startingBalance` fest.

Fehlgeschlagene Anmeldungen werden mit `auth.failed` erfasst. Wenn der Versuch keinem Profil zugeordnet werden kann, bleibt `actorId` leer.

Die erste Inbetriebnahme eines Werks (`werk.commissioned`) löst die Werke-Routen genau einmal aus: nur beim Wechsel auf „In Betrieb“ und nur, wenn das Ereignisprotokoll (auch über den Audit-Eintrag einer gelöschten Meldung) noch keine Inbetriebnahme für dieses Werk kennt. Das Ereignis läuft wie `feed.post_created` in einer Transaktion mit den Abonnenten: Coins buchen `coinRules.reward.werk` (gleich hoch wie `norm`) für den Verantwortlichen mit dem eindeutigen `rewardKey` `werk:<id>`; der Feed zeigt das Ereignis als Aktivitätsmeldung. Ohne Verantwortlichen gibt es nur die Meldung.

Namensschema: `<objekt>.<verb>` in englischer Kleinschreibung, z. B. `norm.created`, `norm.updated`, `norm.deleted`, `series.created`, `profile.updated`, `session.started`, `tafel.viewed`. Neue Typen werden in `packages/shared/src/events.ts` als Union-Typ gepflegt.

### Login-Skins
Jedes Profil wählt einen Skin (`profiles.skin`, Standard `standard`); Freischaltungen stehen in `profile_skins`, der Standard-Skin ist immer frei. Die gültigen Skins pflegt `packages/shared/src/skins.ts`. Der Kern stellt `unlockSkin(db, profileId, skinId)` (idempotent, `apps/server/src/core/skins.ts`) bereit, Module rufen sie auf, der Kern importiert kein Fachmodul. `/api/auth/profiles` liefert nur die Auswahl; `GET /api/auth/skins` und `PUT /api/auth/skin` wirken nur auf das eigene Profil. Der Komplett-Reset (`all`) setzt Auswahl und Freischaltungen zurück. Im Web steht `data-skin` auf dem Login-Rahmen und dem PIN-Pad, Skin-Tokens liegen in `apps/web/src/styles/skins/<id>.css` unter `[data-skin="<id>"]`.

Wofür: Coins (Buchungen auf Ereignisse), Feed (automatische Beiträge), Abzeichen, „Mitarbeiter des Monats“, Daten-Tafeln, Statistiken.

Nach erfolgreicher Norm-Erstellung meldet das Webformular über `core/norm-created.ts` das Browser-Ereignis `ibso:norm.created` mit der Position der Schaltfläche. Die Coin-Anzeige startet dort den Münzflug und lädt das gebuchte Konto neu.

## 8. API-Konventionen

- REST mit JSON unter `/api/<modul>/…`. Eingaben werden mit dem Zod-Schema aus `shared` geprüft (`@hono/zod-validator`).
- Fehlerform: `{ "error": { "code": "norm_not_found", "message": "Norm nicht gefunden." } }`, Meldung auf Deutsch.
- Die Oberfläche ruft die API typsicher über den Hono-Client auf (`hc<AppType>`).
- **Typsichere Modul-Routen:** Jedes Server-Modul exportiert seinen Router als verkettet definierten Hono-Router (`export const router = new Hono<AppEnv>().get(…).post(…)`), ohne ihn als `Hono` zu typisieren. `core/app.ts` hängt jeden Router ausdrücklich in einer Kette ein (`.route('/api/normen', normen.router)`), und `AppType` ist der Typ genau dieser Kette. So kennt `hc<AppType>` alle Modul-Routen. Das Manifest in `modules.ts` liefert nur `id` und Ereignis-Abonnements.
- `/healthz` ist öffentlich. `/api/auth/me`, `/api/auth/profiles`, `/api/auth/photos/:slug` und `/api/auth/login` sind nach der Browser-Anmeldung ohne Profil-Sitzung erreichbar. `GET /api/auth/me` liefert HTTP 200 mit `{ "authenticated": false }` ohne Sitzung oder mit `{ "authenticated": true, "profile": … }` bei einer gültigen Sitzung. Für private Routen legt die Sitzungs-Middleware das Profil unter `c.var.profile` ab. Fehlt eine gültige Sitzung, antwortet sie mit HTTP 403 und dem Fehlercode `session_required`. Admin-Routen erfordern zusätzlich ein Admin-Profil mit eigener PIN.
- Jede Route hat mindestens einen Test.

## 9. Anmeldung

- Das gemeinsame Browser-Passwort (HTTP Basic Auth) schützt die gesamte Anwendung bis auf `/healthz`. Dahinter folgen Boot, Profilauswahl und PIN-Pad mit 4 Stellen zur Anmeldung am gewählten Profil.
- HTTP 401 mit `WWW-Authenticate` ist dem Browser-Passwort vorbehalten. Antworten der Profil-Anmeldung können sonst die in Chromium gespeicherten Browser-Zugangsdaten verwerfen. Falsche PINs ergeben HTTP 403, gesperrte Profile HTTP 423.
- Der Boot läuft ca. 3,6 Sekunden und einmal pro Browser-Tab-Sitzung. Ein Klick auf die Boot-Fläche oder eine beliebige Taste überspringt ihn. Bei „Bewegung reduzieren“ erscheint ein Standbild mit Schaltfläche.
- PIN-Hash mit `scrypt` aus `node:crypto`, eigenes Salz pro Profil.
- Anmelden und PIN-Wechsel teilen einen Fehlversuchszähler. Nach 5 falschen PINs wird das Profil 5 Minuten gesperrt und seine Sitzungen enden. Eine erfolgreiche Anmeldung oder ein erfolgreicher PIN-Wechsel setzt den Zähler zurück. Fehlversuche werden als Ereignisse protokolliert.
- Sitzung: signierte zufällige ID im Cookie `ibso_session` (`HttpOnly`, `Secure`, `SameSite=Lax`), 30 Tage, bei Nutzung höchstens einmal pro Stunde verlängert.
- Start-PINs vergibt der Admin; `pin_must_change` erzwingt beim ersten Anmelden eine eigene PIN.
- „Kollegen einstellen“: nur für angemeldete Admins mit eigener PIN. Name, Foto mit Zuschnitt (quadratisch, 600 × 600), Start-PIN.
- Admin kann PINs zurücksetzen und Sperren aufheben.
- Rudolf der Schneemann (`is_fun`, `can_login = true`, kein Admin) erscheint zuletzt in der Profilauswahl als „Gemeinschaftskonto“. Wer die gemeinsame PIN kennt, kann sich als Rudolf anmelden und handeln.
- Die Verwaltung vergibt Rudolfs gemeinsame PIN über „Anmeldeprofile verwalten“ oder per `node dist/set-pin.js rudolf <PIN>`. Für Rudolf entfällt die Wechselpflicht, und die eigene PIN-Änderung ist gesperrt. Fünf Fehlversuche sperren das gemeinsame Konto und beenden alle Rudolf-Sitzungen. Die Verwaltung kann die Sperre aufheben.

## 10. Design-System

### Haltung

**Die jetzige Seite ist die Vorlage.** Ihr Look bleibt: Satisfactory-Farben, Swiss-Design-Raster, kräftige Ränder, fette breite Schrift, Fachwerk, Neon-Akzente aus dem IBSO-Hauptquartier. Wir **optimieren** ihn, wir erfinden ihn nicht neu. Ziel der Optimierung: weniger Effekte auf einmal, dafür gezielt eingesetzt, damit die Seite nicht nach KI-Baukasten aussieht. Die Seite darf sich lebendig, interaktiv und dynamisch anfühlen.

Quelle für Farben, Schriften, Ränder und Effekte ist `legacy/public/app.css`. Daraus entsteht `apps/web/src/styles/tokens.css` mit CSS-Variablen für Hell und Dunkel (`[data-theme]` auf `<html>`), die Tailwind als Theme nutzt. **Jeder Effekt hängt an einem Token** (`--glow`, `--glow-soft`, `--text-glow`, `--shadow-hard`, …). So lässt sich später an einer Stelle hoch- oder herunterdrehen, ohne Module anzufassen.

Alle Regeln unten sind Leitlinien. Ausnahmen sind erlaubt, wenn sie an der Stelle einen Grund haben. Neue Ausnahmen kurz im Pull Request begründen.

### Grundwerte

- **Farben:** Orange `#FF6600` (Signal: Hauptaktion, aktive Navigation, Markierungen), Blau `#00A0FF` (Links, Fokus, Hinweise), Schwarz `#0D0E0F`, Weiß `#F5F5F2`, Anthrazit `#383E42`, Neon `#FFC27A`, dazu die Flächen- und Textwerte für beide Modi aus der alten CSS. Kacheln und Karten sind im Dunkelmodus dunkel.
- **Schriften** (lokal, keine CDNs): Archivo variabel. Überschriften breit (`font-stretch` 110–125 %) und fett (800–900), oft in Versalien; Fließtext Archivo in normaler Breite, 400/500, 16 px, Zeilenhöhe 1.5. IBM Plex Mono für IDs, Nummern, Kennzahlen, Labels und Systemtexte. Open Sans nur auf Werbetafeln.
- **Form:** eckig, Ränder 3 px (`--border`), feine Linien 1 px. Rundungen nur als begründete Ausnahme.
- **Schatten:** harte, versetzte Schatten ohne Unschärfe passen zum Stil (z. B. `4px 4px 0` wie beim Button-Hover der alten Seite). Weiche, verschwommene Schatten eher nicht.
- **Raster:** 12 Spalten, Abstände in 8-px-Schritten über Tokens, linksbündig. Hierarchie über Größe, Gewicht und Weißraum.
- **Struktur-Elemente aus dem Spiel:** Neonlinie unter dem Kopf, Fachwerk-Muster (`truss.svg`), Hero-Video auf der Normtafel.

### Abstände

Alle Abstände kommen aus den Tokens `--space-1` bis `--space-8` (8-px-Raster). `Panel`, `Card` und `Tile` bringen ihre Werte selbst mit; Module überschreiben sie nicht.

| Zweck | Wert | Token |
|---|---|---|
| Innenabstand `Panel`/`Card` | 16 px Handy, 24 px ab `sm` | `--space-2` / `--space-3` |
| Innenabstand `Tile` | 16 px rundum, links zusätzlich der Streifen (`--stripe`) | `--space-2` |
| Lücke im Raster aus Panels/Cards | 24 px | `--space-3` |
| Lücke im Raster aus Kacheln und Kennzahlen | 16 px | `--space-2` |
| Abstand zwischen Abschnitten einer Seite | 32 px | `--space-4` |
| Seitenrand | 16 px Handy, 24 px ab `sm` | `px-4 sm:px-6` im `main` |
| Kopfzeile (`PanelHeader`, `CardHeader`) | 8 px bis zur Linie, 16 px danach | `--space-1` / `--space-2` |
| Abschnittsüberschrift zu den Karten darunter | 8 px | `--space-1` |
| Stapel im Karteninhalt | 16 px | `--space-2` |

- **Kopfzeilen:** `PanelHeader` hat die starke Linie (3 px, `--border`), `CardHeader` die feine (1 px). Das ist gewollt, die Abstände sind gleich.
- **Überschrift zu Karten: 8 px, nicht 12 px.** Es gibt kein 12-px-Token, und ein Zwischenwert würde das Raster aufweichen. Die Überschrift gehört zu den Karten darunter, 8 px halten sie zusammen, während die 16 px nach den Kopfzeilen im Inneren der Karten klar größer bleiben.
- **Gleiche Innenkante:** Inhalt (Text, Listen, Kennzahlen) beginnt in jeder Karte an derselben Kante, der Innenabstand der Karte. Listenzeilen mit eigenem Rand oder Streifen sitzen bündig an dieser Kante.
- **Ausnahmen:** Mikroabstände in Steuerelementen (Buttons, Badges, Tabellenzellen, Navigation der Kopfleiste, Abstände unter 16 px zwischen Text und Symbol), Boot, PIN-Pad, Mainframe-Anzeige, Tafeln, Druckansicht der Coins und die Kopfleiste (`px-2`/`px-3` am Handy, damit alle Einträge passen).
- Die Messtests in `e2e/spacing.spec.ts` prüfen Lücken und Innenabstände auf Hub, Werke, Normen und Spielstand bei 1280 und 390 px.

### Effekte dosieren

- **Glow und Neon:** bleiben Teil des Looks, aber als Akzent statt überall. Im Ruhezustand leuchten nur wenige Dinge pro Ansicht (z. B. Neonlinie unter dem Kopf, aktive Navigation, Hauptaktion). Mehr Leuchten ist gut in Bewegung und an besonderen Stellen: Hover, Fokus, Erfolgsmomente, Boot, PIN-Pad, Mainframe-Anzeige, Tafeln. Kein Glow auf Fließtext, Eingabefeldern im Ruhezustand oder ganzen Kartenrastern.
- **Farbverläufe:** wo sie etwas leisten (Abdunklung über Video, Lichtreflexe, Animationen), nicht als Deko-Fläche.
- **Milchglas** (halbtransparente, unscharfe Flächen wie bei iOS, `backdrop-filter: blur`): passt nicht zum harten Stil, nur als begründete Ausnahme.
- **Icons:** keine Emojis als Icons. Wenn Icons, dann Outline-Icons aus einem Set (lucide, kommt mit shadcn/ui), einfarbig, in der Strichstärke zum Stil passend.
- **Muster:** Kartenraster und Icon-Karten sind in Ordnung, solange sie Inhalt tragen und nicht nur Fläche füllen.

### Bewegung

- Animationen sind erwünscht: Hover-Effekte, Übergänge, kleine Rückmeldungen, gern auch verspielt.
- Hover-Animationen sind **gewollt und kontrolliert**: Vergrößern, Verschieben oder Leuchten ja, aber das Layout drumherum darf nicht springen (nur `transform`, `opacity`, Farben, Schatten animieren, nie Breite, Höhe oder Abstände).
- Dauer über Tokens `--dur-fast`, `--dur`, `--dur-slow`, `--ease`.
- `prefers-reduced-motion`: alle Animationen aus, es bleibt ein ruhiger Standzustand.

### Texte

Sachlich im Ton einer Behörde, gern trocken-komisch (Aktenvermerke, Dienstanweisungen, Normdeutsch). Keine verbotenen Wörter, aber keine leeren Werbesätze: lieber konkret sagen, was passiert.

### Besondere Stellen (hier darf es richtig abgehen)

- **Boot-Sequenz** (#4): Logo baut sich aus Fachwerk-Linien auf, Systemmeldungen tickern, Flackern, Scanlinien, Leuchten. Überspringbar, einmal pro Sitzung.
- **PIN-Pad** (#4): Ziffern einklicken soll sich gut anfühlen, deutliches Feedback bei falscher und richtiger PIN.
- **Kopfleiste & App-Übersicht** (#34, #41): Am Desktop zweizeilig auf dunklem Fachwerk-Grund mit Neonlinie unten. Zeile 1 (Systemleiste) zeigt links Logo und Titel, rechts in fester Reihenfolge Mainframe-Anzeige, Profilfoto (Benutzermenü), Schalter „Werbung“ (einzeilig mit fester Breite) und Hell/Dunkel. Zeile 2 (Hauptmenü) rendert die nach `order` sortierten Manifest-Einträge einzeilig mit aktiver Markierung (links zuerst der Knopf „Alle Apps“, dann „Übersicht“ (der Hub auf `/`), dann „Normensystem“ als Dropdown für Normtafel/Verzeichnis, „Feed“ (mit Logo), „Fabrikplaner“ und „Mitglieder“ als Dropdown für Team/Rangliste/Shop, rechts angepinnt das Menü „+ Neu“); der Knopf „Alle Apps“ öffnet die OS-artige App-Übersicht (Kacheln mit Icon und Name, Tastatursteuerung inkl. Pfeiltasten, Esc schließt). Auf dem Handy (`< 768 px`) bleibt Zeile 1 kompakt (Logo, Mainframe nur als Ring, Profil, Menüknopf), während rechts angepinnte Aktionen („+ Neu“) in der Leiste sichtbar bleiben; der Menüknopf öffnet die App-Übersicht als Vollbild inklusive Werbung-Schalter und Hell/Dunkel. „Bausteine“ (`/ui`) ist im Footer verlinkt.
- **Mainframe-Anzeige** (#3, #24, #34): kleine, dauerhafte Anzeige in der Kopfleiste, dass man mit den IBSO-Mainframes verbunden ist (z. B. `MAINFRAME IBSO-01 · VERBUNDEN · 23 ms` mit rotierendem Kreis). Die Breite richtet sich nach dem Inhalt ohne Leerraum rechts und bleibt bei Zustandswechseln stabil (die längste Meldung `MAINFRAME IBSO-01 · VERBINDUNG GETRENNT` bestimmt die Breite). Auf schmalen Bildschirmen (`< 1024 px`) erscheint sie kompakt nur als Ring (44 × 44 px) mit voller Meldung per Tooltip bzw. Antippen. Echte Werte: Antwortzeit von `/api/ping`, bei Verbindungsverlust `VERBINDUNG GETRENNT`.
- **Werbetafeln** (#7): eigene Welt mit festen Bildschirmfarben, gleich in beiden Modi, schrill und auffällig. Eigene Tokens mit Präfix `--tafel-`. Der Schalter „Werbung“ bleibt: Tafeln lassen sich jederzeit abschalten.
- Weitere Gimmicks im selben Geist sind willkommen (Systemmeldungen, Stempel, Aktenvermerke, kleine Easter Eggs). Rausnehmen kann man sie immer noch.

### Bausteine und Prüfung

- Bausteine liegen in `ui/`, jeder mit Varianten für beide Modi. Neue Bausteine erscheinen auf der Seite `/ui`.
- Elemente mit wechselndem Zustand (Schalter, Status-Anzeigen, aktive Navigation) haben eine feste Breite; nichts in der Kopfleiste darf beim Umschalten springen. `scrollbar-gutter: stable` auf `html`.
- Kontrast mindestens 4.5:1 in beiden Modi.
- Effekte, Farben und Abstände nur über Tokens, keine festen Werte in Modulen.
- Keine werbetypischen Namen in Klassen, Dateien, IDs oder aria-labels (`ad`, `ads`, `advert`, `banner`, „Werbung“): Werbeblocker blenden solche Elemente aus. Intern heißt alles `tafel…`.

## 11. Sicherheit

- Content-Security-Policy: `default-src 'self'`, `script-src 'self'` (keine Inline-Skripte), keine externen Quellen. Ausnahme für Styles: `style-src 'self' 'unsafe-inline'`, weil Radix (Basis von shadcn/ui) Positionen als Inline-Style setzt und Style-Tags einfügt. Unser eigener Code verwendet trotzdem keine Inline-Styles.
- Keine Geheimnisse im Repo. PINs, Start-PINs und `SESSION_SECRET` nur in Coolify oder persönlich übergeben.
- Uploads (später): Größenlimits, Typprüfung anhand des Inhalts, Speicherung außerhalb des Web-Roots.

## 12. Qualität und CI

`.github/workflows/ci.yml` läuft bei jedem Pull Request und Push auf `main`:

1. `pnpm install --frozen-lockfile`
2. `pnpm biome check`
3. `pnpm -r typecheck`
4. `pnpm -r test`
5. `pnpm -r build`
6. Playwright-Anmeldung in Chromium auf Desktop und emuliertem Handy

`main` ist geschützt: Merge nur per Pull Request mit grüner CI, Squash-Merge.

## 13. Datenübernahme

Die alte Seite exportiert unter `/api/export` (Browser-Passwort nötig) ein JSON:

```json
{ "exported_at": "…", "groups": [], "profiles": [], "series": [], "norms": [] }
```

Das Import-Skript (`apps/server/src/db/import/`) liest diese Datei, leert die Modul-Tabellen und importiert neu. Es lässt sich beliebig oft ausführen. Autorennamen (`created_by`, `updated_by`) werden Profilen zugeordnet (Groß-/Kleinschreibung egal), nicht zuordenbare Namen werden aufgelistet.

## 14. Umschalten

Siehe Bauplan im Backlog-Dokument. Kurz: letzter Export → Import auf `ibso-next` → in Coolify die Domains tauschen (`ibso.mainforge.cloud` ↔ `ibso-alt.mainforge.cloud`) → prüfen → bei Problemen zurücktauschen.

### Überweisungen im Feed

Der Feed stellt über den Kern einen Aktions-Slot für Beitragsentwürfe bereit. Der Coins-Provider belegt ihn mit der Empfänger- und Betragsauswahl. Ein eigenständiger Beitrag oder eine Antwort in der Form `@Tom +20 Coins` löst die Überweisung aus. Der Abonnent von `feed.post_created` erhält den Text nur bei der Zustellung. Beitrag, Ereignis, Buchungen und Ergebnishinweis werden in derselben SQLite-Transaktion gespeichert. Der Feed liest den Hinweis aus dem Erstellungsereignis, auch wenn der Text später bearbeitet wird.

### Gag-Tafeln im Tafeln-Modul (#173, #190)

Feste Gag-Tafeln ohne Daten stehen in `modules/tafeln/catalog.ts` (`buildTafelnByFormat`) und werden in `components/tafel-card.tsx` gezeichnet. Aktuell gibt es 29 Tafeln, davon vier Daten-Tafeln (`fresh`, `emptygroup`, `mdm`, `frei`). Ohne Daten bleiben 25: Format S drei, M elf, L elf; mit allen Daten S fünf, M 13, L 11. Teil 3 (#190) ergänzt sechs Tafeln: `normiert`, `kekse`, `galaxie`, `muenzhandel` (Format M) sowie `weihnacht`, `gruender` (Format L).

- **Wortlaut:** Er steht Zeichen für Zeichen in `GAG_TEXTS` (Quelle für Karte und Laufband) und wird nie „korrigiert“; auch scheinbare Tippfehler gehören zum Gag. Eine Änderung braucht einen neuen Auftrag von Leon. Tests vergleichen den vollständig zusammengesetzten Text exakt (`catalog.test.ts`, `tafeln.test.tsx`).
- **Aufbau:** Kopfzeile (`tafel__kicker`), Text (`tafel__txt--small` bzw. `--mid`), Headline (`tafel__headline`), optional Stempel (`tafel__gagstamp`) und ein eckiges SVG-Symbol (`aria-hidden`; neu: Haken, Keks, Münze; Stechpalme und Stern sind wiederverwendet). Die Zeilen sind durch Leerzeichen getrennt, so dass `textContent` für Screenreader einen zusammenhängenden Satz ergibt.
- **Optik:** je Tafel ein eigener Ton (`normiert`, `weihnacht`, `kekse`, `gruender`, `galaxie`, `muenzhandel`, Typ `TafelGagTone` in `catalog.ts`), alle Farben nur über `--tafel-*`-Tokens in `tafeln.css`. Bewegung nur über `transform`/`opacity` mit Rückfall bei `prefers-reduced-motion`.
- **Lange Wörter:** Die Schriftstufen aus #189 (`use-fit-words.ts`, `data-fit`) verkleinern Text, bis das längste Wort in eine Zeile passt; nie wird mitten im Wort umgebrochen (z. B. „Ooobeeermaaat“, „Schlononius“).
- **Rotation:** Die Kandidaten je Format sind die Listen aus dem Katalog; `selectTafelForSlot` vermeidet weiter Wiederholung am gleichen Platz und Doppelung mit dem Partnerplatz.
- **Prüfung:** Kontrasttest für alle Varianten (`tafeln.test.tsx`), Überlauf für S/M/L bei 1280 und 390 px im Prüfstand (`e2e/tafeln.spec.ts`, `/tafeln/pruefstand`).

### Erweiterungspunkt im Tafeln-Modul

Die Shell umschließt alle Modul-Provider mit `TafelSlotProvider` (`apps/web/src/core/tafel-slot.tsx`). Andere Module melden dort über `useRegisterTafelContributions(sourceId, entries)` reine Tafel-Daten an (z. B. gekaufte 24-h-Tafeln im Format `s`/`m`/`l` und die Münztafel-Rangliste als Daten-Tafel), ohne dass Importe zwischen `tafeln` und anderen Modulen entstehen. Das Tafeln-Modul liest alle Beiträge über `useTafelContributions()` aus und bleibt allein für Darstellung, 12-s-Wechsel, Ablaufprüfung und Ein/Aus-Schalter zuständig. Über denselben Kern-Slot registriert `tafeln` seine Karten-Vorschau (`<TafelPreview>`), damit Gestaltungsdialoge anderer Module die echte Tafel-Vorschau mit `--tafel-*`-Tokens nutzen können.

**Beitragsart `info` (Daten-Tafeln anderer Module).** `ContributedTafel` kennt drei Arten: `custom` (gekaufte Tafel), `ranking` (Rangliste) und `info`. Eine `info`-Tafel hat `id`, `sourceId` (Rückverfolgung zum meldenden Modul), `format` (`s`/`m`/`l`), `tone` (jeder Ton aus `tafelTones`, auch `alert` für Warnungen), `title` (Pflicht), und optional `kicker`, `text`, `value` (große Zahl), `avatar` (internes Foto, z. B. Profilbild), `href` (interner Pfad) und `expiresAt` (ISO-Zeitstempel, danach unsichtbar). Typen, Zod-Schema `tafelInfoSchema` und `normalizeTafelInfo(raw)` liegen in `packages/shared/src/tafeln.ts`: die Funktion bereinigt Steuerzeichen, kürzt Texte (Kicker 40, Titel 60, Text 160, Wert 12 Zeichen), setzt unbekannte Formate auf `m` und Töne auf `neon`, lässt nur interne Pfade für `href` und `avatar` zu und gibt `null` zurück, wenn `id`, `sourceId` oder ein vorhandenes `expiresAt` ungültig sind. Ein Modul meldet seine Tafeln so an (die Liste mit `useMemo` stabil halten):

```tsx
const entries = useMemo(() => [normalizeTafelInfo({ id: "strom:lage", sourceId: "strom", format: "m", tone: "alert", kicker: "Stromlage", title: "Netz unterversorgt", value: "82 %" })].filter((e) => e !== null), [lage]);
useRegisterTafelContributions("strom", entries);
```

`isContributionActive` (`modules/tafeln/catalog.ts`) lässt eine `info`-Tafel nur zu, wenn der Titel nicht leer und `expiresAt` (falls gesetzt) nicht erreicht ist. Rotation: pro Format steht die Liste in der Reihenfolge gekaufte Tafeln, Ranglisten, aktive `info`-Tafeln, feste Tafeln; gekaufte Tafeln und Ranglisten behalten also Vorrang und werden weiterhin sofort auf einem Platz eingeblendet, `info`-Tafeln kommen im normalen 12-s-Wechsel an die Reihe. Masten und Laufband entfernen eine `info`-Tafel von selbst, sobald `expiresAt` verstrichen ist. Darstellung (`components/tafel-info.tsx`, gemeinsam für Karte, Laufband und Vorschau): Format `s` zeigt Titel und Text als einzeilige Laufschrift (nur `transform`), bei `prefers-reduced-motion` steht der Text statisch und mit Auslassungspunkten abgeschnitten; `m` und `l` zeigen Kicker, Foto, Wert, Titel und Text, mit `href` als Link. Die Vorschau für andere Module ist `<TafelPreview kind="info" info={…} />` aus `core/tafel-slot.tsx`. Die Modulgrenze bleibt: `tafeln` importiert kein anderes Modul, andere Module importieren nichts aus `tafeln`; der Datenaustausch läuft nur über `packages/shared` und den Slot im Kern. Tests: `modules/tafeln/info.test.tsx`.
