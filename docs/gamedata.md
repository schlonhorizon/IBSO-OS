# Spieldaten für den Fabrikplaner

## Datenstand und Quellen

Der Datensatz basiert auf **Satisfactory 1.2.3.1, Build 495413, Exportstand 25.06.2026**. Der öffentliche Dump umfasst Rezepte, Freischaltungen und technische Gebäudeparameter. Er verwendet dieselben Unreal-Klassennamen wie der Spielstand. Der Converter prüft die SHA-256 des Dumps. Der [1.2.3.1-Export von Satisfactory Calculator](https://github.com/seanz298/satisfactory-calculator/blob/0b1afeda2bc530dea8ebc10bed2ec8074bc473f5/data/data.json) bestätigt Build und Hash.

**Quelle und Lizenz.** [SatisfactoryLP, gepinnte Docs.json](https://github.com/0xjc/SatisfactoryLP/blob/9a38fc1b383586d2c1dcf46a070e8f1bd3e60f4b/Docs.json) (Repository MIT, Spieldaten Coffee Stain Studios), deutsche Itemnamen aus dem [öffentlichen SCIM-Stable-Export](https://static.satisfactory-calculator.com/data/json/gameData/de-Stable.json?v=1796743281), abgerufen am 08.12.2026 und im Repo eingefroren. Ergänzende Regeln und Werte stammen aus dem [Satisfactory Wiki](https://satisfactory.wiki.gg/wiki/Satisfactory_Wiki).

## Erzeugen und laden

Nach `pnpm install` aus dem Repo-Stamm ausführen. Der Converter braucht Python 3, Node und die vorhandenen pnpm-Abhängigkeiten.

~~~sh
python3 tools/gamedata/generate.py
python3 tools/gamedata/generate.py --check
~~~

Der Converter lädt den Dump vom festgeschriebenen Commit, normalisiert die Daten, sortiert die Schlüssel und prüft das Ergebnis mit Zod. Mit `--source /pfad/zur/Docs.json` lässt sich dieselbe Datei aus einem lokalen Cache lesen. `--check` vergleicht das generierte JSON bytegenau mit der eingecheckten Ausgabe.

Fabrikplaner-Code importiert `gameData`, `gameDataSchema` und Typen wie `GameRecipe` über `@ibso/shared/gamedata`. Die JSON-Datei enthält Felder für Planung und Fortschrittsabgleich. Bilder, Beschreibungen und Kartenkoordinaten bleiben in der Quelle.

Die Oberfläche ergänzt deutsche Rezept-, Gebäude- und Freischaltungsnamen aus demselben SCIM-Stable-Export in `apps/web/src/modules/planer/names-de.json`. Der Rechenkern und gespeicherte Pläne verwenden die Unreal-Schlüssel.

| Feld | Inhalt |
| --- | --- |
| `items` | Deutsche und englische Anzeigenamen, `solid`, `liquid` oder `gas`, ggf. Heizwert in MJ je Stück bzw. m³ |
| `recipes` | Zutaten und Ausgaben pro Charge in Stück oder m³, in Quellreihenfolge. Weitere Ausgaben enthalten die Nebenprodukte. `seconds` gilt für Fertigungsrezepte bei 100 % Takt. `machines` enthält platzierbare Produktionsmaschinen, `handStations` die Handwerksstationen. `alternate` beschreibt die Rezeptklasse und `events` die saisonale Bindung. |
| `buildings`, `machines` | Gebäude und Bauausgaben. Produktionsanlagen, Förderer und separat platzierbare Generatoren haben Leistungs- und Modifikatorwerte unter ihrer Gebäude-ID. Bei variabler Last steht der Bereich am Rezept in `powerMw`. Der Gebäude-Bereich `powerRangeMw` enthält die Schätzwerte des Dumps. |
| `extraction` | Miner Mk.1–3, Wasser- und Öl-Extraktoren, Fracking-Förderer. Die Raten gelten pro Anschluss und Reinheit bei 100 % Takt. Beim Fracking steuert und versorgt `Build_FrackingSmasher_C` die Fördergruppe. |
| `logistics`, `generators` | Band-, Lift- und Rohrkapazitäten pro Minute. Generatoren mit Nennleistung, Brennstoffraten bei Volllast und gegebenenfalls Wasserbedarf oder Abfall. Geothermie hat Leistungsbereiche je Reinheit, der Alien-Leistungsverstärker einen Netzbonus. |
| `schematics`, `researchTrees`, `phases` | HUB, MAM, Festplatten, Shop und sonstige Schematics mit direkten Rezept-, Gebäude- und weiteren Schematic-Freischaltungen. `requires` bewahrt All-/Any-Bedingungen. Phasen liefern Kosten und die nach Abschluss verfügbaren Tiers. Die Freischaltung des Goldpokals ist in dessen Shop-Schematic hinterlegt. |
| `systemFlags`, `modifiers` | Zuordnung der fünf Systemfreischaltungen sowie Konstanten und Quellen für die Berechnung. |

## Berechnung bei Standard-Welteinstellungen

`c` ist der Takt als Faktor (`1` = 100 %), `s` die Zahl der eingesetzten Power Shards und `l` die Zahl der eingesetzten Somersloops. Einheiten sind Stück oder m³ je Minute und MW.

| Größe | Formel | Quelle |
| --- | --- | --- |
| Rezeptdurchsatz | `Menge pro Charge × 60 / Sekunden × c`. Für Ausgaben zusätzlich mit dem Produktionsfaktor `a` multiplizieren. | [Clock speed](https://satisfactory.wiki.gg/wiki/Clock_speed) |
| Taktgrenze mit Power Shards | `min(maxClock, 1 + 0,5 × s)`. Bei drei Slots ergeben sich maximal 250 %. Die Untergrenze taktbarer Maschinen beträgt 1 %. | [Clock speed](https://satisfactory.wiki.gg/wiki/Clock_speed), `mExtraPotential` und `mMinPotential` im Dump |
| Produktion und Strom mit Somersloops | `a = 1 + l × outputBonusPerSomersloop`. Volle Belegung verdoppelt die Ausgabe. Die Eingaben skalieren ausschließlich mit `c`. Der Strombedarf unter Last beträgt `P100 × c^1,321929 × a²`. Bei variabler Leistung lässt sich der Faktor auf die Grenzen des Rezeptbereichs anwenden. | [Production amplifier](https://satisfactory.wiki.gg/wiki/Production_amplifier), `mPowerConsumptionExponent` im Dump (entspricht gerundet `log₂(2,5)`) |
| Förderung | `Rate bei 100 % × c`. Vorkommen mit Reinheit unrein/normal/rein haben die Faktoren `0,5 / 1 / 2`. Wasser hat eine feste Basisrate von 120 m³/min. Bei Fracking ist `c` der Takt des Druckerzeugers. Die nutzbare Rate wird durch angeschlossene Bänder oder Rohre begrenzt. | [Miner](https://satisfactory.wiki.gg/wiki/Miner), [Resource Well Pressurizer](https://satisfactory.wiki.gg/wiki/Resource_Well_Pressurizer) |
| Brennstoffgenerator | `P = P100 × c`. Der Verbrauch bei Volllast beträgt `60 × P / Heizwert`. Wasser und Abfall skalieren linear mit der Leistung bzw. Brennstoffrate. Biomassebrenner drosseln nach Bedarf. Beide integrierten HUB-Brenner liefern je 20 MW. | [Power](https://satisfactory.wiki.gg/wiki/Power), [The HUB](https://satisfactory.wiki.gg/wiki/The_HUB), `mFuel` im Dump |
| Generator-Sonderfälle | Geothermie schwankt um 100/200/400 MW je nach Reinheit und läuft ohne Brennstoff. Der Alien-Leistungsverstärker liefert 500 MW plus einen Netzbonus von 10 %, mit 5 Alien Power Matrices pro Minute 30 %. Beide laufen mit festem Takt. | [Geothermal Generator](https://satisfactory.wiki.gg/wiki/Geothermal_Generator), [Alien Power Augmenter](https://satisfactory.wiki.gg/wiki/Power_augmenter) |

Die Basiskosten des Weltraumaufzugs und die freigegebenen Tiers sind gegen die englische Wiki-Tabelle geprüft. [Space Elevator](https://satisfactory.wiki.gg/wiki/Space_Elevator)

## Spielstand-Schlüssel

Für Unreal-Referenzen genügt der Klassenteil hinter dem letzten Punkt. Die Groß-/Kleinschreibung und vorhandene Suffixe bleiben erhalten. Die `GP_…`-Klassen kommen ohne `_C`.

| Quelle im Spielstand | Datenfeld | Beispiel |
| --- | --- | --- |
| `FGRecipeManager.mAvailableRecipes` | `recipes` | `Recipe_Alternate_Turbofuel_C` |
| `BP_SchematicManager_C.mPurchasedSchematics` | `schematics` | `Schematic_5-3_C`, `Schematic_Alternate_Screw_C`, `Research_Sulfur_TurboFuel_C` |
| `BP_ResearchManager_C.mUnlockedResearchTrees` | `researchTrees` | `BPD_ResearchTree_Sulfur_C` |
| `BP_GamePhaseManager_C.mCurrentGamePhase`, `mTargetGamePhase` | `phases` | `GP_Project_Assembly_Phase_2`, `GP_Project_Assembly_Phase_3` |
| `BP_UnlockSubsystem_C` | `systemFlags` | `mIsMapUnlocked` → `map` → `Schematic_1-3_C` |

`mAvailableRecipes` erfasst die tatsächlich nutzbaren Rezepte. Eine Schematic unter `/Schematics/Alternate/` kann auch über einen MAM-Knoten freigeschaltet werden. Eine Korrektur zum Beispiel in [spielstand.md](spielstand.md) betrifft Kompaktkohle. Ihre ID lautet im Dump `Recipe_Alternate_EnrichedCoal_C`. `Recipe_Alternate_Coal_1_C` steht für Holzkohle.

Der Prüfbericht für RECO6 (Build **523335**) ergab **405/405 Rezept-Referenzen**, **158/158 gekaufte Schematics**, **10/10 MAM-Bäume**, **2/2 Phasenreferenzen** und **5/5 gesetzte Systemflags**. Darunter sind 6 Tutorial- und 27 HUB-Meilensteine, 55 MAM-Knoten, 5 Alternate-Schematics, 60 Shop-Einträge und 5 sonstige Schematics. Die sieben Alternativrezepte sind Teil der 405 Rezept-Referenzen.

~~~sh
pnpm --dir tools/spielstand-probe install --frozen-lockfile
pnpm --dir tools/spielstand-probe probe /absoluter/pfad/zum/spielstand.sav \
  --out /tmp/ibso-spielstand.json --include-unlock-ids
python3 tools/gamedata/generate.py --check --check-save /tmp/ibso-spielstand.json
~~~

## Bekannte Lücken

- Die Basisdaten stammen aus 1.2.3.1, der Spielstand aus 1.2.5.2. Der Abgleich prüft die Schlüssel. Ein vollständiger Wertevergleich mit dem neueren Dump steht aus. In 1.2.5.0 wurden unter anderem Freischaltungen im Alien-Tech-MAM und Übersetzungen korrigiert, in Build 523335 die Rückkehrer-Belohnungen des FICSMAS-Kalenders. Kalender- und Belohnungszustände sind im Datensatz nicht modelliert. [Patch 1.2.5.0](https://satisfactory.wiki.gg/wiki/Patch_1.2.5.0) · [Patch 1.2.5.2, Build 523335](https://store.steampowered.com/news/app/526870/view/679642204775386018)
- Die drei Standard-Materialrezepte `Recipe_Material_Foundation_Default_C`, `Recipe_Material_Wall_Orange_C` und `Recipe_Material_Roof_Ficsit_C` sind Schlüssel-Einträge (`keyOnly: true`). Der Dump enthält für sie keine Mengenwerte. Insgesamt liegen damit 402 der 405 Spielstand-Referenzen mit einem Quelldatensatz vor.
- Zwei Schematic-Abhängigkeitsreferenzen aus dem Dump haben dort keinen Zieldatensatz. `Research_Caterium_6_1_C` und `Schematic_6-4_C` bleiben als Original-IDs erhalten und kommen in den 158 gekauften Einträgen des Test-Spielstands nicht vor.
- Einige Bauausgaben sind nur über ihren `Desc_…`-Schlüssel auflösbar, etwa Fahrzeugpfade oder Varianten von Viertelrampen. Der Eintrag bleibt über sein Rezept und sein Schematic erreichbar. Das betrifft den Rückschluss auf die platzierte Gebäude- bzw. Fahrzeugklasse.
- Der Dump enthält einige alte Rezepte ohne zugewiesene Station. Sie bleiben als `inactive` erhalten. Interne native Workbench-Referenzen stehen außerhalb der Vanilla-Maschinenliste. Ausrüstungsplätze, Scannerfunktionen, kosmetische Belohnungen, Festplatten-Zufallsauswahl und benutzerdefinierte Welt-Multiplikatoren sind im Rechenkern-Datensatz nicht simuliert.
