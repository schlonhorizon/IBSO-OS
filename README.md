# IBSO-OS

Die neue Web-App der IBSO (Intergalaktische Baustandard Organisation): Normen, Team, Werbetafeln und bald Feed, Shop, Gebäude und Fabrikplaner für unsere Satisfactory-Stadt.

- Architektur: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Regeln für Coding-Agents: [`AGENTS.md`](AGENTS.md)
- Aufträge: GitHub Issues, gegliedert in die Milestones „Phase 1 – Fundament“, „Phase 2 – Umzug“, „Phase 3 – Neue Apps“
- Die alte Seite liegt zur Referenz unter [`legacy/`](legacy/README.md) und läuft bis zum Umschalten weiter auf `ibso.mainforge.cloud`.

Neue Seite während der Entwicklung: `https://ibso-next.mainforge.cloud`

## Lokal starten

Voraussetzungen sind Node.js 22 ab Version 22.22 und die in `package.json` festgelegte pnpm-Version. Mit Corepack lässt sich pnpm über `corepack enable pnpm` bereitstellen.

```sh
pnpm install
pnpm dev
```

- Web läuft unter `http://127.0.0.1:4100`. Ist der Port belegt, zeigt Vite den nächsten verfügbaren Port an.
- Die API läuft unter `http://127.0.0.1:4101`. Mit `PORT=4110 pnpm dev` verwenden Server und Vite-Proxy stattdessen Port 4110.
- Vite leitet `/api/*` und `/healthz` an den Server weiter. Die Startseite zeigt den Status von `/api/ping`.

Für eine lokale Prüfung wie in der CI:

```sh
pnpm biome check
pnpm -r typecheck
pnpm -r test
pnpm -r build
```
