# Modellwahl und Kontingente

Welches Tool, welches Modell, welche Stufe. Die Rangfolge: **erst die Qualität der Aufgabe, dann die Verteilung der Kontingente.** Jedes Issue nennt im Abschnitt „Modell“ den Hauptagenten, das Ausweichmodell und wer reviewt.

Stand: Dezember 2026. Modelle ändern sich schnell; wenn ein Modell nicht mehr verfügbar ist, gilt das Ausweichmodell, und diese Datei wird angepasst.

## Die vier Kontingente

| Kontingent | Modelle | Rolle im Projekt |
| --- | --- | --- |
| **Claude (Hauptabo)** | Opus 5.5, Sonnet 5.5 (Reviews: Opus 5.5 · Hoch) | Leon braucht es täglich für anderes. **Schonen.** Nur Planung, Issues schreiben, Abnahme der kritischen Pull Requests, Hilfe wenn ein Agent festhängt. |
| **Codex (ChatGPT)** | GPT-6.2 Sol, GPT-6.2 Astra, Terra, Luna | Arbeitstier für Server, Datenbank, Sicherheit, Logik. |
| **Antigravity – Gemini** | Gemini 4 Neon, Hydrogen, Carbon | Arbeitstier für große Umbauten mit vielen Routine-Änderungen (Orchestrator: Neon plant, Hydrogen setzt um) und für kreative Oberflächen. Denkstufen: niedrig, mittel, hoch. |
| **Antigravity – Claude** | Claude Opus 5.5, Sonnet 5.5 (Aufwand: Standard, Niedrig, Mittel, Hoch) | Eigenes, **kleines** Kontingent (reicht für etwa eine größere Aufgabe pro 5 Stunden). Nur für Gestaltung mit Geschmack: #3 und als Ausweichmodell bei Optik-Aufgaben. Kein Koordinator, keine Reviews. |

## Stufen in den Tools

| In den Docs | Codex | Claude Code | Antigravity (Gemini und Claude) |
| --- | --- | --- | --- |
| low / niedrig | Niedrig | Niedrig | Niedrig |
| medium / mittel | Mittel | Mittel | Mittel |
| high / hoch | Hoch | Hoch | Hoch |
| xhigh | Sehr hoch | Sehr hoch | – |
| max | Maximal | Maximal | – |
| ultra | Ultra | – | – |

„Standard“ nicht wählen: Die Stufe soll immer ausdrücklich gesetzt sein. Maximal und Ultra brauchen wir nicht.

## Grundregeln

1. **Standard:** Codex mit **Sol** (medium bis high) oder Antigravity mit **Orchestrator (Neon + Hydrogen)**. Damit wird der Großteil gebaut.
2. **Schwere Geschütze nur bei Bedarf:** **Astra** (Codex) und **Carbon** (Antigravity) erst, wenn Sol oder Neon an einem harten Problem zweimal gescheitert sind. Dann Astra auf low oder medium; das reicht meist.
3. **Kleine, klar beschriebene Aufgaben** (Texte ändern, Umbenennen, Tests ergänzen, Assets kopieren): **Hydrogen** (Denken mittel) oder Codex **Luna**/**Terra**.
4. **Review immer durch eine andere Modellfamilie** als die, die gebaut hat. Review-Stufe niedriger als die Bau-Stufe (z. B. Sol medium, Neon mittel).
5. **Hauptabo Claude** reviewt nur die Pull Requests, bei denen Fehler teuer werden: #1 (Fundament), #4 (Anmeldung), #8 (Umschalt-Checkliste am Ende) und #12 (Spieldaten und Fabrikplaner).
6. **Parallel arbeiten heißt: verschiedene Kontingente.** Laufen zwei Agents gleichzeitig, dann möglichst nicht im selben Kontingent.
7. **Kontingent leer mitten in der Aufgabe:** Zwischenstand auf den Branch pushen, im Issue kurz notieren, was fertig ist und was fehlt. Dann übernimmt das Ausweichmodell auf demselben Branch.

## Subagenten und Manager-Agent

- Ein Agent, der Subagenten startet, gibt Unteraufgaben an **das kleinste Modell, das reicht**:
  - Code durchsuchen, lesen, zusammenfassen: Hydrogen, Luna oder Sonnet 5.5.
  - Tests schreiben, Routine-Änderungen: dasselbe Modell wie der Hauptagent, eine Stufe niedriger.
  - Nie eine höhere Stufe als der Hauptagent selbst.
- Im Hauptabo Claude (Claude Code) keine Subagenten-Fächer starten.
- Der **Koordinator in Orca** (Anleitung: `docs/ORCHESTRATOR.md`) läuft auf **Antigravity · Gemini Neon · Mittel**. Nie im Hauptabo und nie auf Claude in Antigravity: Dieses Kontingent ist klein (am 7.12. nach etwa 45 Minuten Koordinator plus Opus-Worker leer) und bleibt den Gestaltungsaufgaben vorbehalten. Er verteilt nach der Tabelle unten: höchstens drei Agents gleichzeitig, nie zwei im selben Modul.

## Zuordnung der Issues

| Issue | Hauptagent | Ausweichen | Review |
| --- | --- | --- | --- |
| #1 Grundgerüst | Codex · Sol · high | Antigravity · Claude Opus 5.5 · Hoch | Claude Hauptabo · Opus 5.5 · Hoch |
| #2 Datenbank-Kern | Codex · Sol · high | Antigravity · Orchestrator (Neon hoch) | Antigravity · Neon mittel |
| #3 Design-System und Shell | Antigravity · Claude Opus 5.5 · Hoch | Antigravity · Neon hoch | Codex · Sol medium, Leon schaut drauf |
| #4 Anmeldung | Codex · Sol · xhigh | Codex · Astra · low | Claude Hauptabo · Opus 5.5 · Hoch |
| #5 Modul Normen | Antigravity · Orchestrator (Neon hoch + Hydrogen) | Codex · Sol · high | Codex · Sol medium |
| #6 Modul Team | Antigravity · Gemini Hydrogen · Hoch | Codex · Sol · medium | Codex · Sol medium |
| #7 Modul Tafeln | Antigravity · Neon hoch | Antigravity · Claude Opus 5.5 · Hoch | Codex · Sol medium, Leon schaut drauf |
| #8 Umschalt-Checkliste (`docs/CUTOVER.md`) | Antigravity · Gemini Neon · mittel | Codex · Astra · medium | Claude Hauptabo · Opus 5.5 · Hoch |
| #9 Coins und Shop | Codex · Sol · medium | Antigravity · Orchestrator | Antigravity · Neon mittel |
| #10 Feed | Antigravity · Orchestrator (Neon hoch + Hydrogen) | Codex · Sol · high | Codex · Sol medium |
| #11 Medien und Gebäude | Codex · Sol · high | Antigravity · Claude Opus 5.5 · Hoch | Antigravity · Neon mittel |
| #12 Spieldaten und Fabrikplaner | Prüfung: Antigravity · Neon hoch; Planer: Codex · Astra · medium | Antigravity · Carbon | Claude Hauptabo · Opus 5.5 · Hoch |
| #13 Prüfung Stadtkarte | Antigravity · Neon mittel | Codex · Sol · medium | Leon liest den Bericht |
| #14 Prototyp Spielstand auslesen | Antigravity · Gemini Neon mittel | Codex · Sol · medium | Codex · Sol medium |
| #17 Kleinigkeiten aus Review #16 | Codex · Terra · medium | Antigravity · Gemini Hydrogen mittel | Antigravity · Neon mittel |

Planänderung vom 7.12.: Die Seite bleibt vorerst privat und wird erst ganz am Ende nach den Features (#9 bis #12) umgeschaltet. Die Feature-Issues (#9 Coins und Shop, #10 Feed, #11 Medien und Gebäudekatalog, #12 Spieldaten und Fabrikplaner) hängen **nicht** mehr von #8 ab. Issue #8 ist nur noch eine Umschalt-Checkliste (`docs/CUTOVER.md`) ohne Import-Skript und steht ganz am Ende (hängt von #9–#12 ab).

### Spuren und Reihenfolge

- **Phase 1 und 2 (ohne #8):**
  - **Codex:** #1 → #2 (+ #17 klein nebenbei) → #4
  - **Antigravity Gemini:** Koordinator · #13 → #14 · #5 → #6 → #7
  - **Antigravity Claude:** #3 (sonst nichts, Kontingent ist klein)
- **Phase 3 (Features, vorläufig):** #9 Coins und Shop (Codex) und #10 Feed (Antigravity Gemini) können parallel laufen; danach #11 Medien und Gebäudekatalog sowie #12 Spieldaten und Fabrikplaner.
- **Abschluss (ganz am Ende nach #9–#12):** #8 Umschalt-Checkliste (`docs/CUTOVER.md`, Antigravity · Gemini Neon · mittel).
- **Claude Hauptabo:** Reviews von #1, #4, #8 und #12.

So laufen bis zu drei Agents gleichzeitig, jeder in einem eigenen Kontingent.
