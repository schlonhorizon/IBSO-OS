# Praxisprüfung: Satisfactory-Spielstand auslesen

Ergebnis zu Issue #14. Grundlage ist das Prüfskript unter [`tools/spielstand-probe/`](../tools/spielstand-probe/) mit `@etothepii/satisfactory-file-parser` (v4.1.2, MIT-Lizenz), getestet an unserem echten Spielstand (`RECO6_071226-011324.sav`, Satisfactory 1.2, Build `523335`, SaveVersion `60`, 2,9 MB komprimiert / 53,4 MB entpackt).

## Kurzfassung & Empfehlungen

- **Für den Fabrikplaner (#12): Ja, automatische Übernahme ist zuverlässig machbar.**
  Weltraumaufzug-Phase, höchster verfügbarer sowie höchster gekaufter HUB-Tier, alle HUB-Meilensteine, MAM-Forschungsbäume und -Knoten sowie sämtliche Alternativrezepte lassen sich eindeutig und vollständig aus dem Spielstand auslesen. Eine manuelle Checkliste ist höchstens noch als Fallback sinnvoll (z. B. wenn gerade kein aktueller Spielstand hochgeladen ist).
- **Für die Stadtkarte (#13): Ja, die Positionsdaten reichen voll aus – mit einer wichtigen Korrektur gegenüber `docs/stadtkarte.md`.**
  Positionen (`X, Y, Z` in cm), Rotationen (Quaternion → Yaw) und `mSplineData`-Kurven von Bändern/Rohren sind zentimetergenau vorhanden. **Wichtiger Praxisfund:** Rund **65 % aller gebauten Strukturen** (Fundamente, Wände, Pfeiler, Dächer) liegen seit Satisfactory 1.0 nicht als `SaveEntity` vor, sondern in `FGLightweightBuildableSubsystem` – inklusive gelöschter „Tombstone“-Einträge, die gefiltert werden müssen.
- **Laufzeit & RAM (VPS mit 8 GB):**
  Unser Spielstand (2,9 MB `.sav`, 37 196 Objekte, 36 875 aktive Bauteile) wird im **Batch-Stream-Modus in ~2,0 s** bei **152 MB Stichproben-Max. Heap / 456 MB Stichproben-Max. RSS** gelesen (vs. 222 MB Heap / 580 MB RSS beim vollständigen Laden). Für späte Spielstände (30–100 MB `.sav`) bleibt die Empfehlung aus #13 bestehen: **im Browser (Web Worker) extrahieren** oder serverseitig nur seriell im Stream-Modus mit kleinem Batch-Fenster.

---

## 1. Geprüfter Spielstand & Parser

| Merkmal | Wert |
| --- | --- |
| Parser | `@etothepii/satisfactory-file-parser` `4.1.2` (**MIT-Lizenz**) |
| Datei | `RECO6_071226-011324.sav` (nicht im Repo) |
| Größe komprimiert / entpackt | `2,9 MB` (`3 043 258 B`) / `53,4 MB` (`55 983 254 B`) |
| Spielversion | Satisfactory `1.2+` (`saveHeaderType: 14`, `saveVersion: 60`, `buildVersion: 523335`) |
| Sitzung / Spielzeit / Zeitpunkt | `RECO6` · `42h 12m 36s` (`151 956 s`) · `2026-12-07T00:13:24Z` |
| Mods / Kreativmodus | Nein (`isModdedSave: false`, `creativeModeEnabled: false`) |
| Levels / Objekte gesamt | `1 274` Levels · `37 196` serialisierte `SaveObject`-Einträge |

Der Parser liest den Satisfactory-1.2-Spielstand fehlerfrei ein.

---

## 2. Was sich auslesen lässt (und wie zuverlässig)

| Bereich | Quelle im `.sav` | Ergebnis im Test-Spielstand | Zuverlässigkeit |
| --- | --- | --- | --- |
| **Sitzung, Spielzeit, Zeitstempel** | `SatisfactorySaveHeader` | `RECO6`, `42h 12m 36s`, `2026-12-07T00:13:24Z` | Sehr hoch (immer im Header) |
| **Spielernamen** | `BP_GameState_C.mPlayerInfoCache` (`PerPlatformInfo[].PlayerName`) + `BP_PlayerState_C` | `4` Spieler mit Plattformnamen erkannt, `4` `BP_PlayerState_C` | Hoch (enthält Steam-/Epic-Anzeigenamen; Zuordnung zu IBSO-Profilen über Mapping-Tabelle nötig) |
| **Weltraumaufzug-Phase** | `BP_GamePhaseManager_C` (`mCurrentGamePhase`, `mTargetGamePhase`) | Aktuell **Phase 2** (`GP_Project_Assembly_Phase_2`), Ziel **Phase 3** | Sehr hoch (eindeutiger Klassenpfad) |
| **Tier & HUB-Meilensteine** | `BP_SchematicManager_C.mPurchasedSchematics` (`/Schematics/Progression/Schematic_<tier>-<nr>`) **und** `BP_GamePhaseManager_C.mCurrentGamePhase` | Höchster Tier mit gekauftem Meilenstein: **6** (`highestPurchasedTier`); höchster verfügbarer HUB-Tier: **6** (`highestAvailableTier`, freigeschaltet über Phase 2). Im Spielstand: `6` Tutorial- + `27` Progression-Meilensteine (T1: 3, T2: 4, T3: 4, T4: 5, T5: 8, T6: 3) | Sehr hoch (beide Werte getrennt führen, s. u.) |
| **MAM-Forschungen** | `BP_ResearchManager_C.mUnlockedResearchTrees` + `mPurchasedSchematics` (`/Schematics/Research/`) | `10` freigeschaltete Bäume, `55` erforschte Knoten, `2` nicht eingelöste Festplatten | Sehr hoch |
| **Alternativrezepte** | `mPurchasedSchematics` (`/Schematics/Alternate/`) **und** `FGRecipeManager.mAvailableRecipes` (`/Recipes/AlternateRecipes/`) | `5` Festplatten-Schematics, `7` verfügbare Alternativrezepte im `FGRecipeManager` (`405` Rezepte gesamt) | Sehr hoch – beide Quellen beachten (s. u.) |
| **AWESOME-Shop-Freischaltungen** | `mPurchasedSchematics` (`/Schematics/ResourceSink/`) | `60` Freischaltungen | Sehr hoch |
| **System-Freischaltungen** | `BP_UnlockSubsystem_C` (`mIsMapUnlocked`, `mIsBlueprintsUnlocked`, …) | Alle 5 Flags `true` – **nur mit Workaround** (s. §3) | Mittel (Parser-Bug in `4.1.2`) |
| **Gebäude nach Typ & Anzahl** | `SaveEntity` (`/Buildable/`) **und** `FGLightweightBuildableSubsystem` | `36 875` aktive Bauteile (`165` Typen): `12 678` reguläre Entities (`95` Typen) + `24 197` Lightweight-Instanzen (`70` Typen), `1 378` Tombstones gefiltert | Sehr hoch (wenn beide Quellen kombiniert werden) |
| **Positionen & Förderbänder** | `SaveEntity.transform`, `BuildableTypeInstance.transform`, `mSplineData` | Alle Gebäude mit `(X, Y, Z)` in cm + Quaternion; Bänder mit kubischen Hermite-Kontrollpunkten (`Location`, `ArriveTangent`, `LeaveTangent`) | Sehr hoch |

### Koordinatensystem (am Spielstand bestätigt)

- **Einheit:** Zentimeter (Unreal Units; `100 cm = 1 m`).
- **Achsen:** `X` von West (`-`) nach Ost (`+`), `Y` von Nord (`-`) nach Süd (`+`), `Z` = Höhe (`+` nach oben).
- **Rotation:** 3D-Quaternion `(x, y, z, w)`, aus dem sich der 2D-Drehwinkel (Yaw) direkt berechnen lässt.
- **Förderbänder / Rohre:** `mSplineData` liefert Kontrollpunkte relativ zu `transform.translation` (erster Punkt liegt bei `(0, 0, 0)`, weitere Punkte mit `ArriveTangent` und `LeaveTangent` in cm). Weltkoordinaten ergeben sich durch einfache Addition zu `transform.translation`.
- **Gemessene Gebäudegrenzen im Test-Spielstand (`measuredBuildingBoundsMeters`):**
  `X: -3 358,7 m … -352,8 m` (Spanne `3,01 km`), `Y: -1 973,1 m … +1 661,0 m` (Spanne `3,63 km`), `Z: -114,9 m … +256,8 m` (Spanne `371,6 m`).
- **Kartenreferenzwerte (`mapReferenceBoundsCm`):**
  Die im Satisfactory-Wiki genannten Weltgrenzen (`NW: -324 600, -375 000 cm`, `SO: +425 300, +375 000 cm`, Quelle: [Satisfactory Wiki – World](https://satisfactory.wiki.gg/wiki/World)) sind nur Richtwerte der Spielwelt. Bereits in unserem Test-Spielstand liegt das westlichste Bauteil bei `X = -335 873 cm` und damit außerhalb von `-324 600 cm`. Eine Kartenansicht für #13 sollte ihren sichtbaren Bereich daher aus den **gemessenen Gebäudegrenzen** (`measuredBuildingBoundsCm` / `measuredBuildingBoundsMeters`) ableiten.

### Trennung von gekauftem und verfügbarem HUB-Tier

Für den Fabrikplaner (#12) reicht das Maximum der bereits gekauften Meilensteine allein nicht aus: Nach Abschluss einer Weltraumaufzug-Phase sind neue HUB-Tiers sofort verfügbar, auch wenn darin noch kein einziger Meilenstein gekauft wurde (z. B. nach Abschluss von Phase 2 sind Tiers 5 und 6 verfügbar, selbst wenn der höchste gekaufte Meilenstein noch in Tier 4 liegt). Das Prüfskript weist deshalb zwei Werte getrennt aus:

- `highestPurchasedTier`: höchster HUB-Tier mit mindestens einem gekauften Meilenstein aus `mPurchasedSchematics`.
- `highestAvailableTier`: Maximum aus `highestPurchasedTier` und der Freischaltung über Onboarding bzw. `BP_GamePhaseManager_C.mCurrentGamePhase` (Onboarding abgeschlossen → Tier 2, Phase 1 → Tier 4, Phase 2 → Tier 6, Phase 3 → Tier 8, Phase 4+ → Tier 9; Quelle: [Satisfactory Wiki – Milestones](https://satisfactory.wiki.gg/wiki/Milestones)). Im geprüften Test-Spielstand fallen beide Werte auf **Tier 6** zusammen.

---

## 3. Wichtige Praxisfunde & Stolpersteine

Diese vier Punkte fielen erst beim Testen am echten 1.2-Spielstand auf:

1. **Lightweight Buildables (`FGLightweightBuildableSubsystem`):**
   In `docs/stadtkarte.md` wurde noch angenommen, dass alle Fundamente und Wände als `SaveEntity` gespeichert sind. Tatsächlich liegen **24 197 von 36 875 Bauteilen (~65,6 %)** – darunter sämtliche Beton-/Asphalt-Fundamente, Wände, Fenster, Pfeiler, Rampen und Dächer – gebündelt in `Persistent_Level:PersistentLevel.LightweightBuildableSubsystem` (`BuildableSubsystemSpecialProperties.buildables`). Wer nur `SaveEntity` liest, verliert zwei Drittel der Stadt.
2. **Tombstones in Lightweight Buildables:**
   Abgerissene Lightweight-Bauteile bleiben als freie Array-Slots mit `translation = (0, 0, -100000)` bzw. `scale3d = (0, 0, 0)` im Spielstand erhalten (im Test-Spielstand **1 378 Einträge**). Sie müssen beim Zählen und bei der Karten-Bounding-Box herausgefiltert werden.
3. **Höhen-Ausreißer `BP_ProjectAssembly_C`:**
   Die orbitale Weltraumlift-Station (`BP_ProjectAssembly_C`) liegt unter `/Buildable/Factory/ProjectAssembly/` auf `Z = +2 350 000 cm` (`+23,5 km`). Sie sollte aus Gebäudezählung und Karten-Grenzen ausgeschlossen werden.
4. **Bug in `@etothepii/satisfactory-file-parser@4.1.2` bei `BoolProperty` (Satisfactory 1.2):**
   In `BoolProperty.Parse` prüft die Bibliothek bei UE5-`CompletePropertyTag`s fälschlich `(tag.flags & 0x10) === 1` statt `!== 0`. Da `0x10` gleich `16` ist, liefert `prop.value` bei **jedem** `BoolProperty` immer `false` (u. a. bei `mIsSpaceElevatorBuilt` und allen Flags in `BP_UnlockSubsystem_C`). Der echte Wert steckt jedoch weiterhin intakt in `prop.flags` (`(prop.flags & 0x10) === 0x10`). Das Prüfskript nutzt diesen Workaround; für den späteren Produktiv-Einsatz sollte ein Upstream-Fix geprüft oder der Workaround sauber gekapselt werden.
5. **Alternativrezepte aus zwei Quellen:**
   Im Test-Spielstand stehen `5` Alternativrezepte als Festplatten-Schematics in `mPurchasedSchematics` (`/Schematics/Alternate/`), aber `7` im `FGRecipeManager.mAvailableRecipes` (`/Recipes/AlternateRecipes/`). Grund: Rezepte wie `Compacted Coal` (`Recipe_Alternate_Coal_1_C`) oder `Turbofuel` (`Recipe_Alternate_Turbofuel_C`) werden über MAM-Forschungen freigeschaltet, nicht über Festplatten. Für den Fabrikplaner (#12) ist daher **`FGRecipeManager.mAvailableRecipes`** die verlässlichste Quelle für tatsächlich nutzbare Rezepte.

### Was sich nicht (oder nur indirekt) auslesen lässt

- **Gebäude-Grundrisse (Breite × Länge):** Weiterhin nicht im `.sav` enthalten (wie in #13 beschrieben); eine kleine statische Tabelle pro `typePath` bleibt nötig.
- **Klarnamen der Schematics/Rezepte (Deutsch/Englisch):** Im Spielstand stehen nur interne Unreal-Klassenpfade (z. B. `Schematic_5-3_C`, `Recipe_Alternate_Screw_C`). Für schöne Namen in der Oberfläche braucht #12 ohnehin die Spieldaten (`Docs.json` oder kuratierte Zuordnung).
- **Direkte IBSO-Profil-Zuordnung:** `mPlayerInfoCache` liefert Steam-/Epic-Anzeigenamen, keine IBSO-Slugs.

---

## 4. Laufzeit und Speicherbedarf

Gemessen auf dem IBSO-VPS (2 vCPU, 8 GB RAM, Node.js `v24.23.0`) mit `RECO6_071226-011324.sav` (`2,9 MB` komprimiert, `53,4 MB` entpackt, `37 196` Objekte):

| Modus | Gesamtzeit | Datei lesen | Inflate (zlib) | Objekte parsen | Stichproben-Max. Heap | Stichproben-Max. RSS |
| --- | --- | --- | --- | --- | --- | --- |
| **Batch-Stream** (`--mode stream`, 1 000er-Batches) | `2 001 ms` | `5 ms` | `440 ms` | `1 555 ms` | **`151,8 MB`** | **`456,0 MB`** |
| **Vollständig** (`--mode full`, `Parser.ParseSave`) | `2 003 ms` | `2 ms` | `380 ms` | `1 620 ms` | `221,6 MB` | `579,7 MB` |

Beide Modi liefern **bit-identische** Extraktionsergebnisse. Hinweis zur Speichermessung: Heap und RSS werden über `process.memoryUsage()` an festen Messpunkten (Start, nach Lesen, nach Inflate, nach jedem Parse-Batch bzw. nach `Parser.ParseSave`, Ende) abgefragt. Die angegebenen Werte sind daher **Stichprobenmaxima**; kurzzeitige Spitzen innerhalb eines einzelnen Schritts können darüber liegen.

### Einordnung für den 8-GB-Server

- **Warum der Stream-Modus trotzdem ~456 MB RSS belegt:** `SaveReader.inflateChunks()` entpackt zunächst alle zlib-Chunks in einen zusammenhängenden `ArrayBuffer` (`53,4 MB`), und `FGLightweightBuildableSubsystem` ist ein einzelnes großes Objekt. Der Vorteil des Batch-Streamings liegt darin, dass die zehntausenden `SaveEntity`/`SaveComponent`-Objekte nicht gleichzeitig im V8-Heap liegen – schon bei einem 3-MB-Save spart das ~70 MB Heap und ~124 MB RSS.
- **Hochrechnung auf Spätspiel-Saves (30–80 MB `.sav`):** Der entpackte Body wächst auf ~300–800 MB. Ein vollständiges `Parser.ParseSave` auf dem Server würde den VPS (8 GB geteilt mit Coolify) schnell an die Grenze bringen.
- **Architektur-Fazit:**
  - Für **#12 (Fabrikplaner):** Das Fortschritts-JSON ist winzig (wenige KB). Man kann es im Browser-Worker beim Upload extrahieren **oder** serverseitig per Stream-Parser verarbeiten – solange nur ein Import gleichzeitig läuft und wir ein Dateigrößen-Limit setzen. Noch eleganter: ein gemeinsamer Extraktor (Browser-Worker beim Upload → kleines JSON an die API), dann belastet selbst ein 80-MB-Save den VPS gar nicht.
  - Für **#13 (Stadtkarte):** Die Empfehlung aus `docs/stadtkarte.md` (Extraktion im Browser-Worker, Server speichert nur das kompakte Karten-Snapshot-JSON) ist durch diese Messung klar bestätigt.

---

## 5. Empfehlung für #12 und #13

1. **#12 (Spieldaten und Fabrikplaner):**
   - Spielstand-Import als **primäre Quelle** für Spielfortschritt vorsehen (`BP_GamePhaseManager_C`, `BP_SchematicManager_C`, `BP_ResearchManager_C`, `FGRecipeManager`).
   - Rezepte direkt aus `FGRecipeManager.mAvailableRecipes` übernehmen (erfasst Standard-, MAM- und Festplatten-Alternativrezepte einheitlich).
   - Spielstand-Header (`sessionName`, `playDurationSeconds`, `saveDateTime`) im UI als Stand-Anzeige darstellen („Stand: RECO6 · 42h 12m · 07.12.2026“).
   - Manuelle Überschreibung / Checkliste optional behalten, falls jemand „Was-wäre-wenn“-Szenarien planen will.
2. **#13 (Stadtkarte):**
   - Technisch voll machbar; Positions- und Spline-Daten sind präzise genug für eine maßstabsgetreue 2D-Vektor-/Canvas-Karte inkl. Ebenenfilter (`Z`).
   - Unbedingt **`FGLightweightBuildableSubsystem`** einlesen, **Tombstones filtern** (`translation == (0, 0, -100000)` oder `scale3d == (0, 0, 0)`) und `BP_ProjectAssembly_C` für die Karten-Grenzen ausklammern.
   - Extraktion im **Browser-Worker** durchführen, damit der 8-GB-VPS frei von RAM-Spitzen bleibt.
3. **Gemeinsamer Spielstand-Upload für #12 und #13:**
   - Ein einziger `.sav`-Upload im Browser-Worker kann in einem Durchgang sowohl den **Fortschritts-Snapshot** (#12) als auch den **Karten-Snapshot** (#13) erzeugen – so muss niemand die Datei doppelt hochladen.
