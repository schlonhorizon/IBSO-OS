# AGENTS.md – IBSO

Projektkontext für Coding-Agents (gilt für alle Tools und Modelle).

## Was ist das?

Web-App der IBSO (Intergalaktische Baustandard Organisation), einer Spieler-Organisation in Satisfactory, angelehnt an die DIN: Verzeichnis aller Bauplan-Normen plus ID-Generator. Nutzer: Leon und seine Freunde, ein gemeinsamer Login (HTTP Basic Auth).

## Aufbau

- `server.js`: Node ≥ 22.5, `node:http` + `node:sqlite`, **keine npm-Abhängigkeiten**. API unter `/api/*`, statische Dateien aus `public/`, `/healthz` ohne Login.
- `public/index.html`, `app.css`, `app.js`: Vanilla JS mit Hash-Routing (`#/`, `#/verzeichnis`, `#/neu`, `#/norm/:id`, `#/team`, `#/profil/:slug`).
- Daten: Tabelle `profiles` (feste Mitarbeiter Tom, Grill, Schlon, FlxwDNS, Spaßmitarbeiter Rudolf der Schneemann; Bilder `public/team/<slug>.jpg`, 600×600, gleich zugeschnitten; Akte frei editierbar), Autoren von Normen werden per Namen (Groß-/Kleinschreibung egal) einem Profil zugeordnet. Tabellen `groups` (Namen der Hauptgruppen 1XXX–9XXX, optional), `series` (Hunderter-Reihen, z. B. 1100) und `norms` (Nummer + Teil, eindeutig).
- Schreibweise wie auf der Normtafel im Spiel: `IBSO 1101 - Titel`, `IBSO 1XXX - Name` (Bindestrich mit Leerzeichen).
- Deployment: Dockerfile → Coolify, Volume auf `/data`. Details in `DEPLOY.md`.

## Regeln

- Keine Abhängigkeiten hinzufügen, solange es ohne geht.
- Content-Security-Policy ist streng (`'self'`): keine Inline-Styles, keine Inline-Skripte, keine externen CDNs. Schriften liegen lokal in `public/fonts/`.
- Nutzereingaben im Frontend immer über `esc()` ausgeben.
- Corporate Design: Hauptfarbe `#FF6600`, Akzent `#00A0FF`, Schwarz, Weiß, Anthrazit; Schrift Archivo (breit, fett) für Überschriften, IBM Plex Mono für IDs; eckig, kräftige Borders.
- Look nach dem IBSO-Hauptquartier im Spiel: Neon-Leuchtlinien (`--neon`, `--glow`), Fachwerk-Diagonalen (`public/truss.svg`), Kopf der Normtafel: Video `public/hero.mp4` (1600 px, 30 fps, ohne Ton, stumm in Schleife, Server liefert Range-Anfragen) mit Standbild `hero-poster.jpg`; Screenshot `public/hq.jpg` als Rückfall und bei „Bewegung reduzieren“.
- Hell- und Dunkelmodus über `data-theme` auf `<html>` (gesetzt von `public/theme.js`, folgt standardmäßig dem System). Farben nur über die CSS-Variablen, nie fest im Code, damit beide Modi funktionieren.
- Werbemasten (`public/tafeln.js`): links und rechts je drei Tafeln (S oben, L Mitte, M unten), wechseln alle 12 s, nur ab 1600×800 px. Sprüche aus der Spielstadt plus Daten-Tafeln (neueste Norm, Mitarbeiter des Monats, freie Nummern, leere Hauptgruppe). Schalter „Werbung“ im Kopf, Standard an (`data-tafeln` auf `<html>`, `localStorage` `ibso.ads`). Tafelfarben sind feste Bildschirmfarben, gleich in beiden Modi; Schrift Open Sans. Neue Sprüche: Eintrag im Objekt `ADS` je Format. **Keine werbetypischen Namen** (Klassen, Dateien, IDs, aria-labels mit „ad“, „ads“, „Werbung“): Werbeblocker blenden solche Elemente aus. Deshalb heißt alles `tafel…`.
- Oberflächensprache Deutsch.
- Datenbankschema nur abwärtskompatibel ändern (bestehende `/data/ibso.db` muss weiter funktionieren).
