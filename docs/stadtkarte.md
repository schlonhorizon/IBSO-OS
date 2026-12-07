# Prüfung: Stadtkarte aus dem Satisfactory-Spielstand

Machbarkeitsprüfung zu Issue #13. Ziel ist die Klärung, ob und mit welchem Aufwand sich aus einem Satisfactory-Spielstand (`.sav`) eine Stadtkarte für IBSO-OS erzeugen lässt.

## Kurzfassung

**Empfehlung: Machen – aber schlank als 2D-Vektor-/Canvas-Karte auf Basis vorverarbeiteter Snapshots.**

- Satisfactory-Spielstände (`.sav`) lassen sich mit **`@etothepii/satisfactory-file-parser`** (TypeScript, MIT-Lizenz, kompatibel mit Satisfactory 1.0, 1.1 und 1.2) zuverlässig auslesen. Die Bibliothek passt direkt in unseren TypeScript-/Node-/React-Stack.
- Gebäude, Positionen, Rotationen, Farben, Schilder sowie exakte Kurvenverläufe von Förderbändern, Rohren und Gleisen (`mSplineData`) sind im Spielstand enthalten.
- **Zwei wichtige Einschränkungen:**
  1. Gebäude-Grundrisse (Breite × Länge in Metern) stehen weder im `.sav` noch in `Docs.json` und brauchen eine kleine statische Zuordnungstabelle.
  2. Große Spielstände (30–100 MB komprimiert) belegen beim vollständigen Parsen viel RAM. Auf unserem VPS (8 GB RAM, geteilt mit Coolify) sollte das Parsen daher **clientseitig im Browser (Web Worker)** beim Hochladen erfolgen; der Server speichert nur das kompakte, extrahierte Karten-JSON.
- **Grober Aufwand:** ca. **2–3 Arbeitstage** (2–3 Issues) für ein voll funktionsfähiges MVP.

---

## 1. Spielstände: Speicherorte, Format und Dateigröße

### Speicherorte

Alle Spielstände liegen als einzelne `.sav`-Dateien vor (Blueprints liegen getrennt als `.sbp`/`.sbpcfg` im Unterordner `blueprints/`):

| Umgebung | Pfad |
| --- | --- |
| Windows (Steam & Epic) | `%LOCALAPPDATA%\FactoryGame\Saved\SaveGames\<Account-ID>\` |
| Linux / Steam Deck (Proton) | `~/.local/share/Steam/steamapps/compatdata/526870/pfx/drive_c/users/steamuser/AppData/Local/FactoryGame/Saved/SaveGames/` |
| Dedicated Server (Linux) | `~/.config/Epic/FactoryGame/Saved/SaveGames/server/` |
| Dedicated Server (Windows) | `%LOCALAPPDATA%\FactoryGame\Saved\SaveGames\server\` (bei Systemdienst ggf. unter `%WINDIR%\System32\config\systemprofile\AppData\Local\...`) |

**Hinweis für Dedicated Server:** Seit Satisfactory 1.0 bringt der Dedicated Server eine eingebaute **HTTPS-API** (Standard-Port `7777`, Token-Auth via `PasswordLogin`) mit dem Endpunkt `DownloadSaveGame` mit. Damit ließe sich der aktuelle Spielstand später auch automatisiert abrufen, ohne dass jemand manuell eine Datei hochladen muss.

### Dateiformat (`.sav`)

`.sav`-Dateien nutzen ein angepasstes Binärformat auf Basis der Unreal-Engine-Serialisierung:

1. **Unkomprimierter Save-Header:** Enthält globale Metadaten wie `SaveHeaderVersion`, `SaveVersion`, `BuildVersion`, `MapName`, `SessionName` und `PlayDuration`.
2. **Komprimierter Body (zlib-Chunks):** Der eigentliche Spielstand ist in aufeinanderfolgende zlib-komprimierte Blöcke aufgeteilt. Jeder Block hat einen Chunk-Header mit der Unreal-Signatur (`0x9E2A83C1`), komprimierter und unkomprimierter Größe (Standard-Blockgröße max. 128 KiB / `131072` Bytes).
3. **Entpackter Inhalt:** Nach dem Zusammensetzen der Chunks liegen das `Persistent_Level` sowie Sublevels vor. Darin befinden sich serialisierte `SaveEntity`-Objekte (Akteure wie Gebäude, Förderbänder, Züge) und `SaveComponent`-Objekte mit typisierten Eigenschaften (`FPropertyTag`).

Das Format ändert sich bei größeren Spiel-Updates (z. B. 1.0 → 1.1 → 1.2) schrittweise; Parser müssen daher aktiv gepflegt sein.

### Dateigröße und Speicherbedarf

Die Dateigröße wächst mit der Anzahl gebauter Objekte:

| Spielphase | Typische `.sav`-Größe (komprimiert) |
| --- | --- |
| Frühspiel | ca. 3–8 MB |
| Mittelspiel (Öl, Züge, Aluminium) | ca. 10–25 MB |
| Spätspiel / Megafabrik / große Stadt | ca. 30–100+ MB |

**Wichtig für den Betrieb:** Durch die zlib-Kompression und die tiefe Verschachtelung der Unreal-Objektstruktur ist der entpackte Objektbaum im Arbeitsspeicher ein Vielfaches größer als die `.sav`-Datei (bei großen Spielständen mehrere hundert MB bis über 1 GB im V8-Heap).

---

## 2. Frei nutzbare Parser und Bibliotheken

Alle unten genannten Repositories wurden im Dezember 2026 über GitHub geprüft:

| Projekt | Sprache | Lizenz | Aktivität / Spielversion | Eignung für IBSO-OS |
| --- | --- | --- | --- | --- |
| [`@etothepii/satisfactory-file-parser`](https://github.com/etothepii4/satisfactory-file-parser) | TypeScript | **MIT** | Aktiv (Stand 09/2026), U8, **1.0, 1.1, 1.2** | **Sehr gut.** Gleicher Stack (Node + Browser), MIT, inkl. `ReadableStreamParser` zur RAM-Schonung. |
| [`GreyHak/sat_sav_parse`](https://github.com/GreyHak/sat_sav_parse) | Python | **GPL-3.0** | Aktiv (Stand 11/2026), 1.0/1.1+ | Gering. Fremde Laufzeit im Container nötig und Copyleft-Lizenz (GPL-3.0). |
| [`R3dByt3/SatisfactorySaveNet`](https://github.com/R3dByt3/SatisfactorySaveNet) | C# (.NET 8+) | **MIT** | Aktiv (Stand 11/2026), 1.0/1.1+ | Gering. Bräuchte eine .NET-Laufzeit im Container. |
| [`moritz-h/satisfactory-3d-map`](https://github.com/moritz-h/satisfactory-3d-map) | C++ (+ Python) | **GPL-3.0** | Aktiv (Stand 04/2026) | Nicht direkt einbindbar (C++ / GPL-3.0), aber sehr gute technische Referenz zur `.sav`-Struktur. |
| [`MakotoE/satisfactory-save-file`](https://github.com/MakotoE/satisfactory-save-file) | Rust | **MIT** | **Inaktiv seit 06/2021** | Ungeeignet (veraltet, kein 1.0/1.1). |
| [`AnthorNet/SC-InteractiveMap`](https://github.com/AnthorNet/SC-InteractiveMap) (SCIM) | JavaScript | **Keine offene Lizenz** | Aktiv (Stand 10/2026) | **Nicht nutzbar.** Quellcode und Assets sind laut Repo ausschließlich zu Lernzwecken einsehbar; jede Wiederverwendung ist untersagt. |

**Zwischenfazit:** `@etothepii/satisfactory-file-parser` ist der einzige aktiv gepflegte, frei unter MIT nutzbare Parser im TypeScript-/JavaScript-Ökosystem und deckt Satisfactory 1.0 bis 1.2 ab.

---

## 3. Was sich auslesen lässt

### Gebäude und Bauteile

Jedes platzierte Bauteil (Fundamente, Wände, Dächer, Maschinen, Lager, Strommasten, Bahnhöfe, Schilder, Beleuchtung) ist ein `SaveEntity` mit:

- **Typ (`typePath`):** Eindeutiger Klassenpfad, z. B. `Build_Foundation_8x4_01_C`, `Build_ConstructorMk1_C`, `Build_PowerPoleMk2_C`. Daraus lassen sich Kategorien (Architektur, Produktion, Logistik, Energie, Verkehr, Deko) ableiten.
- **Position (`translation`):** 3D-Koordinaten `(X, Y, Z)` in **Zentimetern** (Unreal Units; In-Game-Meter = Wert ÷ 100). Über `Z` lässt sich ein **Ebenen-/Höhen-Filter** für mehrstöckige Gebäude umsetzen.
- **Ausrichtung (`rotation`):** 3D-Quaternion `(X, Y, Z, W)`. Für eine 2D-Draufsicht lässt sich daraus direkt der Drehwinkel (Yaw) berechnen.
- **Farben:** Farb-Slot (`mColorSlot`) bzw. benutzerdefinierte Farbwerte (`mCustomizationData`), sodass Stadtviertel oder Gebäude-Farbcodierungen sichtbar bleiben.
- **Metadaten je Gebäude:** Aktives Rezept (`mCurrentRecipe`), Schildtexte (`mSignData`), Stations- und Zugnamen, Übertaktung.

**Einschränkung bei Grundrissen:** Im `.sav` stehen nur Mittelpunkt und Rotation, **nicht** die Breite und Länge eines Gebäudes. Auch die mit dem Spiel gelieferte `Docs.json` enthält keine Bounding-Box-Maße. Für eine maßstabsgetreue 2D-Karte braucht man daher eine kleine statische Zuordnungstabelle (z. B. Fundamente 8 × 8 m, Constructor 8 × 10 m, Assembler 10 × 15 m – Maße sind im Satisfactory-Wiki dokumentiert) plus ein sinnvolles Standard-Rechteck als Fallback für nicht gelistete Typen.

### Förderbänder, Rohre, Gleise und Leitungen

Lineare Infrastruktur (`Build_ConveyorBeltMk1..6`, `Build_Pipeline_*`, `Build_RailroadTrack_*`, `Build_PowerLine_*`, Hypertubes) speichert ihren Verlauf über die Eigenschaft **`mSplineData`**:

- Ein Array von Kontrollpunkten mit jeweils `Location` (relativ zur Entity-Position), `ArriveTangent` und `LeaveTangent`.
- Daraus lassen sich **exakte kubische Hermite-/Bézier-Kurven** für den Straßen-, Schienen-, Rohr- und Förderbandverlauf zeichnen.
- Die einzelnen Items auf den Förderbändern sind ebenfalls im Spielstand enthalten, sollten für eine Stadtkarte aber beim Extrahieren verworfen werden, um die Kartengröße klein zu halten.

### Weitere auslesbare Daten

- Spielstand-Metadaten (Sitzungsname, Spielzeit, Zeitstempel)
- Kartenmarkierungen / Stempel (`mMapMarkers`), Radartürme
- Positionen von Zügen, Fahrzeugen und Spielern

### Koordinatensystem und Hintergrundkarte

Die Spielwelt *MASSAGE-2(A-B)b* umfasst ca. **47,1 km²** mit festen Weltgrenzen:

- **Nordwest-Ecke:** `X = -324 600` cm, `Y = -375 000` cm (`-3246 m`, `-3750 m`)
- **Südost-Ecke:** `X = +425 300` cm, `Y = +375 000` cm (`+4253 m`, `+3750 m`)

**Hinweis zur Hintergrundkarte:** Die In-Game-Geländekarte unterliegt dem Urheberrecht von Coffee Stain Studios (Wiki-Versionen stehen unter CC BY-NC-SA; Kacheln von SCIM dürfen gar nicht übernommen werden). Für IBSO-OS bietet sich stattdessen eine **reine 2D-Vektor-/Canvas-Stadtkarte auf einem technischen Koordinatenraster** im IBSO-Look (`docs/ARCHITECTURE.md` §10) an – rechtlich unbedenklich, gestochen scharf in jeder Zoomstufe und optisch konsistent mit dem Rest der App.

---

## 4. Empfehlung und Architektur-Skizze

### Entscheidung: **Machen (schlankes 2D-MVP)**

Die Stadtkarte ist technisch gut machbar, passt sauber in die Modul-Architektur von IBSO-OS (`apps/web/src/modules/karte` und `apps/server/src/modules/karte`) und liefert echten Mehrwert für die Gruppe (Übersicht über Stadtteile, Infrastruktur, Ebenen und spätere Verknüpfung mit dem Gebäude-Modul).

### Empfohlener Datenfluss (VPS-schonend)

Unser Server hat 2 vCPU und 8 GB RAM, geteilt mit Coolify. Um RAM-Spitzen auf dem Server zu vermeiden, sollte die `.sav`-Datei **nicht** bei jedem Aufruf und im MVP auch **nicht** auf dem Server geparst werden:

1. **Upload & Extraktion im Browser:** Ein angemeldetes Mitglied wählt eine `.sav`-Datei aus. Ein **Web Worker** im Browser parst sie lokal mit `@etothepii/satisfactory-file-parser` (die UI bleibt flüssig) und reduziert sie auf ein kompaktes **Karten-Snapshot-JSON** (nur Metadaten, Gebäude-Typ/Position/Yaw/Z/Farbe/Schildtext, Spline-Punkte).
2. **Speicherung auf dem Server:** Nur dieses kompakte JSON (typisch wenige hundert KB bis wenige MB statt 50+ MB `.sav`) wird an `/api/karte/snapshots` hochgeladen und im Datenverzeichnis (`$DATA_DIR/karte/`) bzw. als Metadaten-Eintrag in SQLite abgelegt.
3. **Anzeige:** Alle anderen Mitglieder laden direkt den fertigen Snapshot und rendern ihn auf einem HTML5-`<canvas>` mit Pan, Zoom, Ebenen-Filter (`Z`), Kategorie-Schaltern (Fundamente, Maschinen, Bänder, Rohre, Gleise, Strom, Schilder) und Klick-Inspektion. Ein natives `<canvas>` schafft problemlos 10 000–50 000 Objekte ohne zusätzliche Rendering-Abhängigkeit.

*Optionale Ausbaustufe:* Falls später automatische Updates ohne Browser gewünscht sind, kann ein serverseitiger Import über die Dedicated-Server-API (`DownloadSaveGame`) mit dem `ReadableStreamParser` von `@etothepii/satisfactory-file-parser` ergänzt werden.

### Risiken und Grenzen

- **Spiel-Updates:** Neue Satisfactory-Patches können das `.sav`-Format ändern; man ist auf zeitnahe Updates von `@etothepii/satisfactory-file-parser` angewiesen.
- **Pflege der Grundriss-Tabelle:** Neue oder seltene Gebäude fallen auf Standard-Rechtecke zurück, bis ihre Maße eingetragen sind.
- **Browser-Speicher bei sehr großen Spielständen:** Bei Spielständen über ~50 MB kann der Browser-Worker je nach Rechner einige Sekunden brauchen und 1–2 GB RAM belegen.
- **Kein Satelliten-/Geländebild:** Ohne eigene Höhenlinien-Generierung sieht man das gebaute Stadtgebiet auf dem IBSO-Koordinatenraster, nicht das natürliche Gelände.

### Grober Aufwand

| Paket | Inhalt | Grober Aufwand |
| --- | --- | --- |
| **1. Import & Datenmodell** | Modul-Gerüst `karte`, Browser-Worker mit `@etothepii/satisfactory-file-parser`, Extraktor-Schema in `packages/shared`, API zum Hochladen und Abrufen von Snapshots + Tests | ca. 1–1,5 Tage |
| **2. 2D-Kartenansicht (MVP)** | HTML5-Canvas im IBSO-Stil (Hell/Dunkel über Tokens), Pan/Zoom, Koordinatenraster, Gebäude-Grundriss-Tabelle, Spline-Renderer für Bänder/Rohre/Gleise, Kategorie- & Höhen-Filter, Detail-Panel | ca. 1–1,5 Tage |
| **Gesamt MVP** | **Nutzbare Stadtkarte per `.sav`-Upload** | **ca. 2–3 Tage** |
| *Optional später* | Dedicated-Server-Abruf (`DownloadSaveGame`), Snapshot-Historie / Vergleich, Verknüpfung mit dem Gebäude-Modul | jeweils ca. 0,5–1 Tag |

---

## 5. Quellen

- **Parser (TypeScript, MIT):** `etothepii4/satisfactory-file-parser` – <https://github.com/etothepii4/satisfactory-file-parser> und npm <https://www.npmjs.com/package/@etothepii/satisfactory-file-parser>
- **Parser (Python, GPL-3.0):** `GreyHak/sat_sav_parse` – <https://github.com/GreyHak/sat_sav_parse>
- **Parser (C#, MIT):** `R3dByt3/SatisfactorySaveNet` – <https://github.com/R3dByt3/SatisfactorySaveNet>
- **Parser & Format-Referenz (C++, GPL-3.0):** `moritz-h/satisfactory-3d-map` – <https://github.com/moritz-h/satisfactory-3d-map>
- **Parser (Rust, MIT, inaktiv seit 2021):** `MakotoE/satisfactory-save-file` – <https://github.com/MakotoE/satisfactory-save-file>
- **SCIM-Lizenzhinweis (nicht frei nutzbar):** `AnthorNet/SC-InteractiveMap` – <https://github.com/AnthorNet/SC-InteractiveMap>
- **Satisfactory Wiki (Save-Dateien, Pfade, Weltkarte, Gebäude-Maße):** <https://satisfactory.wiki.gg/wiki/Save_files> und <https://satisfactory.wiki.gg/wiki/Map>
- **Dedicated Server HTTPS API (`DownloadSaveGame`):** Mitgeliefert im Spiel unter `CommunityResources/DedicatedServerAPIDocs.md` (dokumentiert u. a. im Satisfactory Wiki unter <https://satisfactory.wiki.gg/wiki/Dedicated_servers/HTTPS_API>)
