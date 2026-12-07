# AGENTS.md – IBSO-OS

Regeln für alle Coding-Agents (Claude Code, Codex, Antigravity und andere). Vor jedem Auftrag lesen, zusammen mit `docs/ARCHITECTURE.md`.

## Arbeitsablauf

1. Jeder Auftrag ist ein GitHub Issue. Lies das Issue ganz, inklusive „Abnahme“ und „Hängt ab von“. Ist eine Abhängigkeit noch offen, sag das und fang nicht an.
2. Arbeite auf einem eigenen Branch `issue-<nr>-<kurzname>`, ausgehend vom aktuellen `main`.
3. Bleib im Umfang des Issues. Was dir zusätzlich auffällt, gehört in einen Kommentar im Issue, nicht in den Code.
4. Öffne einen Pull Request mit `Closes #<nr>`, einer kurzen Beschreibung und einer Checkliste der Abnahmekriterien. Kennzeichne, was du nicht prüfen konntest.
5. Die CI muss grün sein. Nur Leon mergt.

## Regeln

- **Module bleiben getrennt.** Ändere nur dein Modul sowie `core`/`ui`/`shared`, wenn das Issue es verlangt. Nie Dateien eines anderen Moduls.
- **Ein Look.** Oberfläche nur aus den Bausteinen in `apps/web/src/ui`, Farben und Abstände nur über Tokens. Keine festen Farbwerte in Modulen, keine Inline-Styles.
- **Gestaltung nach `docs/ARCHITECTURE.md` §10:** Swiss Design, eckig, kräftige Ränder. Kein Glow, keine Verläufe, keine weichen Schatten, keine Rundungen, keine Emojis als Icons, keine Werbe- oder KI-Floskeln. Laut sein dürfen nur die dort genannten Ausnahmen (Boot, PIN-Pad, Mainframe-Anzeige, Werbetafeln).
- **Datenbank:** höchstens eine Migration pro Pull Request. Vor dem Merge auf `main` rebasen und die Migration mit `drizzle-kit generate` neu erzeugen. Nie eine gemergte Migration ändern.
- **Tests:** Jede neue API-Route bekommt mindestens einen Test. Bestehende Tests nicht abschwächen, um grün zu werden.
- **Sprache:** Oberflächentexte und Fehlermeldungen auf Deutsch, Code und Bezeichner auf Englisch, Commit-Nachrichten auf Deutsch.
- **Keine werbetypischen Namen** (`ad`, `ads`, `advert`, `banner`, „Werbung“) in Klassen, Dateien, IDs oder aria-labels. Werbeblocker blenden sie aus. Werbetafeln heißen intern `tafel…`.
- **Barrierefreiheit:** echte Buttons und Links, Kontrast 4.5:1 in Hell und Dunkel, `prefers-reduced-motion` beachten.
- **Keine Geheimnisse** im Repo (PINs, Passwörter, `SESSION_SECRET`).
- **Neue Abhängigkeiten** nur, wenn nötig, mit Begründung im Pull Request.
- **`legacy/` ist nur Referenz:** lesen ja, ändern oder importieren nein.
- Ändert sich eine Konvention, aktualisiere `docs/ARCHITECTURE.md` bzw. diese Datei im selben Pull Request.

## Befehle (sobald das Grundgerüst steht)

```
pnpm install
pnpm dev          # Web und Server lokal
pnpm biome check  # Codestil
pnpm -r typecheck
pnpm -r test
pnpm -r build
```
