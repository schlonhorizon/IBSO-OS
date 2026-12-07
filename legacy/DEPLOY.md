# Deployment auf Coolify (Hostinger-VPS)

Dieses Dokument ist als Auftrag für einen Coding-Agent (Claude Code, Codex …) auf dem VPS geschrieben.

## Ziel

Die App aus diesem Repo (`schlonhorizon/ibso`, Branch `main`) läuft als eigene Application in Coolify, per HTTPS erreichbar, mit dauerhaft gespeicherter Datenbank. Jeder Push auf `main` deployt automatisch neu.

## Vorgaben

- **Der Agent läuft als normaler Benutzer (`leon`), nicht als root.** Alles läuft über die Coolify-API per HTTP: keine `docker`-Befehle, kein `sudo`, keine Rechte-Änderungen am Server. Das Repo muss dafür nicht geklont werden, Coolify holt den Code selbst von GitHub.

- **Nichts an bestehenden Coolify-Ressourcen ändern.** Insbesondere der ING-Prototyp muss unverändert weiterlaufen.
- Build Pack: **Dockerfile** (liegt im Repo-Root), Port **3000**
- Health Check: Pfad `/healthz` (ohne Login erreichbar)
- Umgebungsvariablen:
  - `AUTH_USER` = `ibso`
  - `AUTH_PASSWORD` = ein sicheres, zufälliges Passwort (z. B. `openssl rand -base64 18`); am Ende Leon mitteilen
- **Persistenter Speicher (wichtig):** Volume, gemountet auf `/data`. Ohne das ist die Datenbank nach jedem Redeploy leer.
- Domain: dieselbe Domain bzw. dasselbe Schema wie beim ING-Prototyp verwenden, mit Subdomain `ibso` (z. B. `ibso.<domain>`). Falls dort keine eigene Domain genutzt wird: die von Coolify vorgeschlagene sslip.io-Adresse. HTTPS über Coolify/Let's Encrypt.
- Quelle: GitHub-Repo `schlonhorizon/ibso`. Falls Coolify schon eine GitHub-App bzw. Deploy-Key-Verbindung hat (vermutlich vom ING-Projekt), diese nutzen. Auto-Deploy bei Push auf `main` aktivieren.

## Vorgehen

1. Coolify-API finden (lokal meist `http://localhost:8000/api/v1`, sonst über die Coolify-Domain) und mit dem Token von Leon ansprechen (Coolify → *Keys & Tokens*, Rechte: Schreiben + Deploy). Gibt es kein Token oder ist die API abgeschaltet, Leon fragen. Dann die bestehende Konfiguration nur lesen: Projekte, Server, GitHub-Quelle, Domain des ING-Prototyps.
2. Neue Application `ibso` im passenden Projekt anlegen (eigenes Projekt „IBSO“ ist okay), mit den Vorgaben oben.
3. Deployen und prüfen:
   - `curl -s -o /dev/null -w "%{http_code}" https://<domain>/` → `401`
   - `curl -s -u ibso:<passwort> https://<domain>/api/series` → JSON mit den Reihen 1000, 1100, 1200, 2100
   - Container einmal neu starten bzw. Redeploy auslösen, danach prüfen, dass ein zuvor angelegter Test-Eintrag noch da ist (Volume funktioniert), Test-Eintrag wieder löschen.
4. Leon zurückmelden: URL, Benutzername, Passwort und den Namen des Volumes laut Coolify.

## Backup

Die Datenbank ist eine einzelne SQLite-Datei (`/data/ibso.db`). Zusätzlich gibt es in der App den JSON-Export im Footer (`/api/export`).
