# IBSO-OS

Die neue Web-App der IBSO (Intergalaktische Baustandard Organisation): Normen, Team, Werbetafeln und bald Feed, Shop, Gebäude und Fabrikplaner für unsere Satisfactory-Stadt.

- Architektur: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Regeln für Coding-Agents: [`AGENTS.md`](AGENTS.md)
- Aufträge: GitHub Issues, gegliedert in die Milestones „Phase 1 – Fundament“, „Phase 2 – Umzug“, „Phase 3 – Neue Apps“
- Die alte Seite liegt zur Referenz unter [`legacy/`](legacy/README.md) und läuft bis zum Umschalten weiter auf `ibso.mainforge.cloud`.

Neue Seite während der Entwicklung: `https://ibso-os.mainforge.cloud`

## Lokal starten

Voraussetzungen sind Node.js 22 ab Version 22.22 und die in `package.json` festgelegte pnpm-Version. Mit Corepack lässt sich pnpm über `corepack enable pnpm` bereitstellen.

```sh
pnpm install
pnpm dev
```

- Web läuft unter `http://127.0.0.1:4100`. Ist der Port belegt, zeigt Vite den nächsten verfügbaren Port an.
- Die API läuft unter `http://127.0.0.1:4101`. Mit `PORT=4110 pnpm dev` verwenden Server und Vite-Proxy stattdessen Port 4110.
- Vite leitet `/api/*` und `/healthz` an den Server weiter. Die Startseite zeigt den Status von `/api/ping`.
- Lokal und in Tests ist das Browser-Passwort am Server optional. Setze zum Aktivieren `BASIC_AUTH_USER` und `BASIC_AUTH_PASSWORD` gemeinsam. Ist nur eine Variable gesetzt, startet der Server ohne den Schutz und gibt eine Warnung aus.

Für die erste Anmeldung eine Start-PIN setzen, etwa mit `pnpm --silent --filter server set-pin schlon <PIN>`. Die CLI nutzt `DATA_DIR` oder lokal `apps/server/data`. Beim ersten Anmelden muss das Profil eine neue PIN wählen. Im gebauten Container lautet der Befehl `node dist/set-pin.js schlon <PIN>`.

Vor dem ersten Start der Produktion in Coolify `BASIC_AUTH_USER`, `BASIC_AUTH_PASSWORD` und `SESSION_SECRET` hinterlegen. `SESSION_SECRET` muss ein zufälliger Wert mit mindestens 32 Byte sein. Der Server verlangt das Browser-Passwort für alle Pfade außer `/healthz`. Nach der Browser-Anmeldung folgen Boot, Profilauswahl und PIN. Die Start-PINs direkt an die Teammitglieder übergeben.

Für eine lokale Prüfung wie in der CI:

```sh
pnpm biome check
pnpm -r typecheck
pnpm -r test
pnpm -r build
pnpm exec playwright install chromium --only-shell
pnpm test:e2e
```
