# spielstand-probe

Eigenständiges Prüfskript (Issue #14, nicht Teil des pnpm-Workspaces der App) zum Auslesen von Satisfactory-Spielständen (`.sav`) mit `@etothepii/satisfactory-file-parser`.

## Installation

```bash
cd tools/spielstand-probe
pnpm install --ignore-workspace
```

## Verwendung

```bash
# Standard: Batch-Stream-Modus (schont den Heap), Ausgabe als JSON-Datei
node src/probe.ts /pfad/zum/spielstand.sav --out /tmp/ibso-issue-14/bericht.json

# Vergleich mit vollständigem In-Memory-Parsing (Parser.ParseSave)
node src/probe.ts /pfad/zum/spielstand.sav --out /tmp/ibso-issue-14/bericht-full.json --mode full

# Ausgabe direkt auf stdout
node src/probe.ts /pfad/zum/spielstand.sav

# Statistikbericht für Issue #103
umask 077
node src/probe.ts /pfad/zum/spielstand.sav --statistics --include-unlock-ids --out /tmp/ibso-103-spielstand-statistik/bericht.json
```

Voraussetzung: Node.js `>= 22.18.0` (natives TypeScript-Stripping). `.sav`-Dateien und erzeugte Berichte gehören nicht ins Repo.

Mit `--statistics` enthält `statistics.objectClasses` das vollständige Histogramm der Objekt-Header mit erfolgreich gelesenen Objekten, inklusive Komponenten. `statistics.lightweight` zählt aktive Instanzen und Tombstones und zeigt `builtBy`-Häufigkeiten. `regularBuildableFields` zählt Ersteller-, Besitz- und Zeitkandidaten bei regulären Buildables und alle vorhandenen Felder der Gebäude-Stichprobentypen. `buildings` und `counters` zeigen je eine Stichprobe pro ausgewählter Klasse. Größere Sammlungen enthalten Länge und bis zu drei Beispiele. Die Spielerdaten und Zählermaps von `FGStatisticsSubsystem` enthalten alle Einträge mit ausgeblendeten privaten Werten. Set-Mitglieder der Scan-Funde werden nur gezählt. Parserwarnungen erscheinen im Statistikmodus als Anzahl.

Die Probe gibt Spieler als `Spieler A`, `Spieler B` usw. nach dem Cache-Index aus. Der Statistikmodus blendet außerdem freie Texte, Konto-IDs, Dateinamen und Sessionnamen aus und ersetzt Instanzpfade durch Berichts-IDs. Behandle auch diesen Bericht wegen der enthaltenen Inventare, Positionen und Weltzustände als privat. Die ausgewerteten Kennzahlen und ihre Grenzen stehen im [Bericht zu #103](../../docs/spielstand-statistik.md).
