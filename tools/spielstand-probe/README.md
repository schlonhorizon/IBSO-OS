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
```

Voraussetzung: Node.js `>= 22.18.0` (natives TypeScript-Stripping). `.sav`-Dateien und erzeugte Berichte gehören nicht ins Repo.
