# AGENTS.md – IBSO-OS

Regeln für alle Coding-Agents, egal mit welchem Modell: Codex (Sol, Astra, Terra, Luna), Antigravity (Gemini Neon, Hydrogen, Carbon sowie Claude) und Claude Code. Vor jedem Auftrag lesen, zusammen mit `docs/ARCHITECTURE.md`.

Diese Datei ist die einzige Regeldatei. Codex und Antigravity lesen sie direkt, Claude Code über `CLAUDE.md`. Lege keine `GEMINI.md` an (sie würde diese Datei in Antigravity überstimmen) und halte diese Datei unter 12 000 Zeichen.

## Arbeitsablauf

1. Jeder Auftrag ist ein GitHub Issue. Lies das Issue ganz, inklusive „Abnahme“ und „Hängt ab von“. Ist eine Abhängigkeit noch offen, sag das und fang nicht an.
2. Arbeite auf einem eigenen Branch `issue-<nr>-<kurzname>`, ausgehend vom aktuellen `main`.
3. Bleib im Umfang des Issues. Was dir zusätzlich auffällt, gehört in einen Kommentar im Issue, nicht in den Code.
4. Öffne einen Pull Request mit `Closes #<nr>`, einer kurzen Beschreibung und einer Checkliste der Abnahmekriterien. Kennzeichne, was du nicht prüfen konntest.
5. Die CI muss grün sein. Nur Leon mergt. **Nie auf `main` pushen**, auch nicht mit `--force` oder `--amend`: GitHub setzt den Branch-Schutz bei diesem privaten Repo nicht durch, die Regel gilt trotzdem.
6. Bei Aufgaben, die mehr als etwa fünf Dateien berühren: vor dem Programmieren einen kurzen Plan als Kommentar ins Issue schreiben. So kann ein anderes Modell übernehmen, falls dein Kontingent ausgeht.
7. Ist dein Kontingent mitten in der Aufgabe erschöpft: Zwischenstand pushen und im Issue notieren, was fertig ist und was fehlt.

## Modellwahl

- Welches Tool, Modell und welche Stufe eine Aufgabe bekommt, steht im Issue unter „Modell“ und in `docs/MODELLE.md`.
- Startest du Subagenten, gib Unteraufgaben an das kleinste Modell, das reicht, nie an eine höhere Stufe als deine eigene (Details in `docs/MODELLE.md`).
- Nenne im Pull Request, mit welchem Tool, Modell und welcher Stufe gearbeitet wurde.

## Regeln

- **Module bleiben getrennt.** Ändere nur dein Modul sowie `core`/`ui`/`shared`, wenn das Issue es verlangt. Nie Dateien eines anderen Moduls.
- **Ein Look.** Oberfläche nur aus den Bausteinen in `apps/web/src/ui`, Farben und Abstände nur über Tokens. Keine festen Farbwerte in Modulen, keine Inline-Styles.
- **Gestaltung nach `docs/ARCHITECTURE.md` §10:** Die jetzige Seite ist die Vorlage, wir optimieren sie. Effekte (Glow, Verläufe, Schatten) dosiert und nur über Tokens, harte Schatten statt weicher, eckig, keine Emojis als Icons. Hover-Animationen gewollt, aber ohne dass das Layout springt. Richtig laut dürfen Boot, PIN-Pad, Mainframe-Anzeige und Werbetafeln sein.
- **Datenbank:** höchstens eine Migration pro Pull Request. Vor dem Merge auf `main` rebasen und die Migration mit `drizzle-kit generate` neu erzeugen. Nie eine gemergte Migration ändern.
- **Tests:** Jede neue API-Route bekommt mindestens einen Test. Bestehende Tests nicht abschwächen, um grün zu werden.
- **Sprache:** Oberflächentexte und Fehlermeldungen auf Deutsch, Code und Bezeichner auf Englisch, Commit-Nachrichten auf Deutsch.
- **Keine werbetypischen Namen** (`ad`, `ads`, `advert`, `banner`, „Werbung“) in Klassen, Dateien, IDs oder aria-labels. Werbeblocker blenden sie aus. Werbetafeln heißen intern `tafel…`.
- **Barrierefreiheit:** echte Buttons und Links, Kontrast 4.5:1 in Hell und Dunkel, `prefers-reduced-motion` beachten.
- **Keine Geheimnisse** im Repo (PINs, Passwörter, `SESSION_SECRET`).
- **Neue Abhängigkeiten** nur, wenn nötig, mit Begründung im Pull Request.
- **`legacy/` ist nur Referenz:** lesen ja, ändern oder importieren nein.
- Ändert sich eine Konvention, aktualisiere `docs/ARCHITECTURE.md` bzw. diese Datei im selben Pull Request.

## Arbeiten auf dem Server

Die Agents laufen auf dem VPS, auf dem auch Coolify mit den Live-Seiten läuft.

- **Keine `docker`-Befehle** (kein Build, kein Start, kein `prune`, kein `ps`). Den Docker-Build prüft die CI.
- **Ports:** nie 80, 443, 3000, 6001, 6002 oder 8000. Für lokale Server einen freien Port ab 4100 nehmen (`PORT=41xx`, Vite mit `--port` und `--strictPort false`).
- Schwere Läufe (Playwright, kompletter Build) nur einmal am Ende, nicht in Schleife. Bis zu drei Agents teilen sich 2 CPU-Kerne und 8 GB Arbeitsspeicher.
- Nichts außerhalb des eigenen Worktrees ändern, keine globalen Installationen, kein `sudo`.
- Texte für `gh` (Issues, PRs, Kommentare) und Aufträge an andere Agents immer über eine Datei übergeben (`--body-file`), nie als Inline-Text mit Backticks oder `$`: Die Shell führt sie sonst als Befehl aus.
- Ein `pre-push`-Hook im Repo auf dem Server sperrt Pushes auf `main`. Nicht umgehen (kein `--no-verify`).

## Befehle (sobald das Grundgerüst steht)

```
pnpm install
pnpm dev          # Web und Server lokal
pnpm biome check  # Codestil
pnpm -r typecheck
pnpm -r test
pnpm -r build
```
