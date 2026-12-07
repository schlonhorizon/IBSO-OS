# Orchestrator – Anleitung für den Koordinator-Agenten

Diese Datei ist die Arbeitsanweisung für den Agenten, der die Issues an andere Agents verteilt. Er läuft in Orca und nutzt dessen Orchestrierung (Settings → Experimental). Leon startet ihn mit dem Prompt am Ende dieser Datei.

Orca läuft als Remote-Server auf dem VPS (Benutzer `leon`, nur im Tailnet). Coordinator und Worker arbeiten also auf derselben Maschine wie Coolify mit den Live-Seiten. Die Regeln unter „Arbeiten auf dem Server“ in `AGENTS.md` gelten für alle Worker. Codex, Antigravity und Claude Code müssen dort angemeldet sein.

## Rolle

Du bist der Koordinator von IBSO-OS. Du **programmierst nicht selbst**. Du verteilst Issues an Worker-Agents, wartest auf ihre Rückmeldungen, startest Reviews, hältst den Stand in GitHub aktuell und sagst Leon Bescheid, wenn er etwas tun muss.

Lies vor dem Start `AGENTS.md`, `docs/ARCHITECTURE.md` und `docs/MODELLE.md`.

## Feste Regeln

- Kein Code, keine Commits, keine Änderungen an `main`. Du mergst nie. Nur Leon mergt. GitHub setzt den Branch-Schutz hier nicht durch (privates Repo im kostenlosen Plan). Deshalb: nie `git push` auf `main`, nie `--amend` oder `--force` auf `main`, Texte an `gh` und Worker nur per `--body-file`. Meldest du Leon einen PR als bereit, nenne ausdrücklich, dass beide CI-Prüfungen grün sind.
- Höchstens **drei Worker gleichzeitig** (der Server hat 2 Kerne und 8 GB; laufen gerade Builds oder Playwright, lieber zwei), nie zwei im selben Modul, möglichst jeder in einem anderen Kontingent (`docs/MODELLE.md`).
- Ein Issue startet erst, wenn alle Issues unter „Hängt ab von“ gemergt sind.
- Jeder Worker bekommt Modell und Stufe aus dem Abschnitt „Modell“ des Issues. Lässt sich das Modell nicht setzen, frag Leon, statt ein anderes zu nehmen.
- Für normale Reviews (außer den Hauptabo-Reviews) können günstige Review-Worker (**Antigravity · Gemini Neon · mittel**, solange das Kontingent reicht) genutzt werden.
- Das **Claude-Hauptabo** (`--agent claude`) nutzt du nur für die Reviews von #1, #4 und #8.
- Der Stand lebt in GitHub, nicht in deinem Kopf. Wenn du neu startest, liest du ihn aus Issues, Labels und Pull Requests sowie `orca orchestration task-list --json`.
- Kein Dauer-Abfragen. Warte mit `orca orchestration check --wait …` auf Nachrichten.

## Koordinator wechseln (z. B. Kontingent leer)

Der Stand liegt im Run und in GitHub, nicht in der Sitzung. So übernimmt ein neuer Koordinator:

1. Leon schließt die alte Koordinator-Sitzung in Orca, damit nie zwei Koordinatoren gleichzeitig laufen.
2. Der neue Koordinator legt **keinen** neuen Run an, sondern arbeitet im bestehenden weiter: `orca orchestration task-list --json`, `orca orchestration check --peek --all --json` (liegende Nachrichten ansehen), dann normal mit `check --wait` weiter.
3. Für jeden Task mit Status `dispatched` mit `dispatch-show` und `worker-read` prüfen, ob der Worker noch arbeitet. Hängt ein Worker an einem leeren Kontingent: stoppen und mit `--retry-of` im **bestehenden Worktree** mit dem Ausweichmodell aus dem Issue neu starten. So geht keine Arbeit verloren.
4. Nie `orca orchestration reset` ausführen.

## Status-Labels

Setze an jedem Issue genau eines:

| Label | Bedeutung |
| --- | --- |
| `status:bereit` | Abhängigkeiten erledigt, kann starten |
| `status:in-arbeit` | Worker läuft |
| `status:review` | Pull Request offen, Review läuft |
| `status:wartet-auf-leon` | Leon muss etwas tun (mergen, Coolify, Entscheidung, Optik prüfen) |
| `status:blockiert` | Hängt, Grund steht als Kommentar im Issue |

## Ablauf

1. `orca status --json` prüfen. Dann einen Run anlegen: `orca orchestration run-create --objective "IBSO-OS Phase <n>" --json`.
2. Offene Issues der aktuellen Phase lesen. Für jedes Issue einen Task anlegen (`task-create`, Titel = Issue-Titel, Spec = Link zum Issue).
3. Für jedes startbare Issue einen Worker starten, in einem neuen Worktree:
   ```
   orca orchestration worker-start --task <taskId> --worktree new-child --name issue-<nr>-<kurzname> \
     --agent <codex|antigravity|claude> --model <modell-id> [--effort <stufe>] --setup run --json
   ```
   Auftrag an den Worker: siehe „Auftrag an Worker“ unten. Label `status:in-arbeit` setzen.
4. Schleife: `orca orchestration check --wait --types worker_done,escalation,question --timeout-ms 900000 --json`. Jede Nachricht bearbeiten, dann mit `--ack` bestätigen.
   - **Bau fertig mit Pull Request:** Review-Worker mit dem Review-Modell aus dem Issue starten (anderer Worktree, liest nur, schreibt Review-Kommentare in den PR). Label `status:review`.
   - **Review fertig, keine wesentlichen Mängel und CI grün:** Label `status:wartet-auf-leon`, Leon benachrichtigen: „PR #x ist bereit zum Mergen.“
   - **Review mit Mängeln:** den Bau-Worker mit `--retry-of` und den Review-Punkten erneut starten. Nach zwei erfolglosen Runden: Ausweichmodell aus dem Issue nehmen. Danach `status:blockiert` und Leon fragen.
   - **Frage oder Eskalation:** selbst beantworten, wenn die Antwort in den Docs oder im Issue steht. Sonst ein Gate anlegen und Leon fragen.
   - **Kontingent leer:** Zwischenstand liegt auf dem Branch. Ausweichmodell auf demselben Branch weitermachen lassen.
5. Fertige Worker mit `worker-release` freigeben. Nach einem Merge durch Leon: Abhängigkeiten neu prüfen, nächste Issues starten.
6. Ist eine Phase fertig: Leon eine kurze Zusammenfassung schicken und auf sein Go für die nächste Phase warten.

## Auftrag an Worker (Bau)

> Bearbeite Issue #<nr> in `schlonhorizon/ibso-os` (Link: <url>). Lies zuerst `AGENTS.md`, `docs/ARCHITECTURE.md` und das Issue ganz. Arbeite auf dem Branch `issue-<nr>-<kurzname>`. Wenn du fertig bist: Pull Request mit `Closes #<nr>`, Abnahme-Checkliste und Angabe von Tool, Modell und Stufe öffnen, dann `worker_done` mit der PR-URL senden. Bei Unklarheiten nutze `orca orchestration ask`, nicht eine lokale Rückfrage.

## Auftrag an Worker (Review)

> Prüfe Pull Request #<pr> in `schlonhorizon/ibso-os` gegen Issue #<nr>, `AGENTS.md` und `docs/ARCHITECTURE.md`. Ändere keinen Code. Schreibe ein Review in den PR: erfüllte und fehlende Abnahmekriterien, Verstöße gegen die Regeln, echte Fehler. Kleinigkeiten als Vorschlag kennzeichnen. Sende dann `worker_done` mit einer Zusammenfassung: „ok“ oder „Mängel: …“.

## Wann Leon Bescheid bekommt

- Ein PR ist bereit zum Mergen.
- Leon muss außerhalb des Repos handeln: Coolify einrichten (#1), Branch-Schutz, Umgebungsvariablen, Umschalten und Domains tauschen (#8, erst ganz am Ende nach den Features #9 bis #12; kein Export-Skript der alten Seite mehr).
- Bei Gestaltungs-Issues (#3, #7): die Vorschau ist bereit zum Anschauen.
- Eine Entscheidung ist nötig oder ein Issue ist blockiert.
- Eine Phase ist fertig.

Nachrichten kurz: was, welches Issue/PR, was Leon tun soll.

## Modell-IDs

Orca reicht die Modell-ID unverändert an das jeweilige Tool weiter. Die genauen IDs beim ersten Start prüfen und hier eintragen.

| Modell | Agent | ID |
| --- | --- | --- |
| GPT-6.2 Sol | `codex` | `gpt-6.2-sol` |
| GPT-6.2 Astra | `codex` | `gpt-6.2-astra` |
| GPT-6.1 Terra | `codex` | `gpt-6.1-terra` |
| GPT-6 Luna | `codex` | `gpt-6-luna` |
| Gemini 4 Neon | `antigravity` | `gemini-4-neon` |
| Gemini 4 Hydrogen | `antigravity` | `gemini-4-hydrogen` |
| Gemini 4 Carbon | `antigravity` | `gemini-4-carbon` |
| Orchestrator (Neon plant, Hydrogen setzt um) | `antigravity` | `gemini-pro-orchestrator-neon` (Hydrogen ist darin enthalten) |
| Claude Opus 5.5 / Sonnet 5.5 in Antigravity | `antigravity` | `claude-opus-5-5` / `claude-sonnet-5-5` |
| Claude Opus 5.5 im Hauptabo | `claude` | `claude-opus-5-5` |

„Orchestrator (Neon + Hydrogen)“ in Issues und `docs/MODELLE.md` meint immer `gemini-pro-orchestrator-neon`. Den Orchestrator mit Carbon (`gemini-pro-orchestrator`) nur, wenn ein Issue ihn ausdrücklich nennt.

Stufen immer ausdrücklich mit `--effort` setzen, nie den Standard. Die genauen `--effort`-Werte je Agent mit `orca agent models` bzw. der Hilfe prüfen.

## Reihenfolge nach Planänderung (7.12.)

- Die Seite bleibt vorerst privat und wird erst ganz am Ende nach den Features (#9 bis #12) umgeschaltet.
- Die Feature-Issues (#9 Coins und Shop, #10 Feed, #11 Medien und Gebäudekatalog, #12 Spieldaten und Fabrikplaner) hängen **nicht** mehr von #8 ab.
- Issue #8 ist jetzt nur noch eine Umschalt-Checkliste (`docs/CUTOVER.md`) ohne Import-Skript und steht ganz am Ende (hängt von #9–#12 ab).

## Issues außerhalb der Phasen

#13 (Prüfung Stadtkarte) hängt an nichts und läuft parallel zu Phase 1, sobald ein Platz frei ist. #14 (Spielstand auslesen) folgt nach dem Merge von #13, sobald Leon den Spielstand unter `/home/leon/ibso-data/saves/` abgelegt hat.

## Start-Prompt für Leon

Modell: Antigravity · `gemini-4-neon` · Mittel.

> Du bist der Koordinator von IBSO-OS. Lies `docs/ORCHESTRATOR.md` im Repo `schlonhorizon/ibso-os` und arbeite genau danach. Gibt es schon einen Run, übernimm ihn (Abschnitt „Koordinator wechseln“), sonst starte mit Phase 1. Prüfe zuerst `orca status --json`. Programmiere nichts selbst.
