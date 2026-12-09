# Spielstand-Statistik

Im untersuchten Satisfactory-Spielstand lassen sich **Spielerzustand und der Ersteller vieler noch vorhandener Gebäude** vier Spielern zuordnen. Das Spiel speichert zusätzlich Bau-, Abriss-, Handwerks- und Aufhebezähler. Ihre Spielerverweise sind in diesem Save größtenteils leer. Für **Forschung und Meilensteine** lässt sich der gemeinsame Freischaltungsstand auslesen. Ein Käufer, ein Abschlusszeitpunkt je Freischaltung und eine bestätigte Abschlussreihenfolge fehlen.

## Quelle und Auswertung

Ausgewertet wurde der ungemoddete IBSO-Spielstand vom **7. Dezember 2026, 00:13:24 UTC**, Save-Header 14, Save-Version 60, Build 523335 (Parser-Einstufung Satisfactory 1.2+). Alle Zahlenbeispiele stammen aus diesem Save. Die [Probe](../tools/spielstand-probe/README.md) nutzt `@etothepii/satisfactory-file-parser` 4.1.2. Der Statistiklauf liest die Objekt-Header und Nutzdaten levelweise in Batches. Er prüft Actor-Properties, Komponenten und klassenspezifische Daten. Bei Lightweight-Instanzen liest er zusätzlich das Format des Buildable-Subsystems. [Parser und Formatbeschreibung](https://github.com/etothepii4/satisfactory-file-parser/blob/main/GUIDE.md)

Der Lauf ergab **37.196 reguläre Objekte in 1.274 Levels und 208 Klassen**. Darunter sind 12.678 als reguläre Buildables gezählte Actors. Hinzu kommen **24.197 aktive Lightweight-Instanzen in 70 Klassen** und 1.378 übersprungene Lightweight-Tombstones. Komponenten, Level-Referenzen und Lightweight-Instanzen zählen unterschiedlich. `statistics.objectClasses` enthält das vollständige Histogramm mit Klassenpfad und Anzahl. `statistics.lightweight.classes` zählt aktive Instanzen getrennt. 63 reguläre Klassen markiert die Probe anhand ihres Namens als Statistik- oder Spielerkandidaten. Siehe auch [Grundprobe aus #14](spielstand.md).

| Klassenpfad | Anzahl |
| --- | ---: |
| `/Script/FactoryGame.FGFactoryConnectionComponent` | 12.145 |
| `/Game/FactoryGame/Buildable/Factory/ConveyorBeltMk3/Build_ConveyorBeltMk3.Build_ConveyorBeltMk3_C` | 2.181 |
| `/Game/FactoryGame/Buildable/Factory/SignDigital/Build_StandaloneWidgetSign_SmallVeryWide.Build_StandaloneWidgetSign_SmallVeryWide_C` | 1.996 |
| `/Script/FactoryGame.FGInventoryComponent` | 1.989 |
| `/Script/FactoryGame.FGConveyorChainActor` | 1.180 |
| `/Script/FactoryGame.FGPowerInfoComponent` | 726 |
| `/Game/FactoryGame/Character/Player/BP_PlayerState.BP_PlayerState_C` | 4 |
| `/Script/FactoryGame.FGStatisticsSubsystem` | 1 |
| `/Script/FactoryGame.FGResourceSinkSubsystem` | 1 |
| `/Script/FactoryGame.FGScannableSubsystem` | 1 |

Die drei letzten Subsysteme enthalten die eigentlichen Statistiken, Senkenpunkte und Fundzustände. Für Maschinen und Transport lohnt sich zusätzlich der Blick auf Actors und Komponenten, etwa `FGConveyorChainActor`, `FGPowerCircuit`, `FGPowerInfoComponent` und die Inventare. Die Häufigkeit einer Klasse allein gibt keinen Aufschluss über die Semantik ihrer Felder.

## Statistik, Beleg und Zuverlässigkeit

„Teilweise“ bedeutet, dass es einzelne belegte Spielerwerte und zugleich nicht zuordenbare Daten gibt. „Hoch“ bezieht sich auf den ausgelesenen Wert im geprüften Save. Bei einer offenen Interpretation steht die Einschränkung direkt in der Tabelle.

| Statistik | Quelle im `.sav` | Beispielwert | Pro Spieler | Zuverlässigkeit |
| --- | --- | --- | --- | --- |
| Spielzeit und Speicherzeitpunkt | Header `playDurationSeconds`, `saveDateTime` und `BP_GameState_C.mPlayDurationWhenLoaded` | 151.956 s bzw. 42 h 12 min 36 s. Der Save entstand um 00:13:24 UTC. | Nein | Hoch für Weltspielzeit und Zeitpunkt des Saves |
| Spieler und aktueller Standort | `BP_GameState_C.mPlayerInfoCache`, `BP_PlayerState_C.mOwnedPawn`, Transform von `Char_Player_C` | Vier Spieler. Spieler A bei ca. (−2.467,45, −565,84, 23,98) m in Weltkoordinaten. | Ja | Hoch für den Snapshot |
| Inventar und Ausrüstung | `mInventoryStacks` im Hauptinventar `Char_Player_C.mInventory` und in Equipment-Komponenten | Je 54 Hauptinventarslots, bei Spieler B ein Drahtstapel mit 336 Stück | Ja | Hoch für gespeicherte Stacks und Slots |
| Ersteller aktuell vorhandener Bauobjekte | Actor-Property `BuiltBy` und Lightweight-`builtBy` | 32.872 zuordenbar von 36.875 regulär und lightweight gezählten Buildables | Ja, bei gültigem Handle | Hoch für gespeicherten Ersteller. 4.003 Handles fehlen oder sind ungültig. |
| Kumulativ gebaut und abgerissen | `FGStatisticsSubsystem.mActorsBuiltCount` | 53.259 `Total`, 6.523 `TotalDismantled` über 200 Typschlüssel | Teilweise | Hoch als Summe der Save-Zähler. Siehe Vergleich mit dem Objektbestand unten. |
| Werkbank-/Handwerksmengen | `mItemsManuallyCraftedCount` → `ItemAmounts` | 8.132 Stück über alle Einträge, bei Spieler A z. B. 504 Eisenplatten | Teilweise | Hoch für gespeicherte Mengen. 5.187 Stück mit leerem Spielerverweis. |
| Aufgehobene Gegenstände | `mItemsPickedUp` → `ItemAmounts` | 12.939 Stück, darunter 1.206 Blätter bei Spieler A und insgesamt 4.200 FICSMAS-Geschenke | Teilweise | Hoch für Save-Zähler. Eindeutige Fundorte erfordern einen Weltabgleich. |
| Verbrauch und Kreaturen | `mConsumablesConsumedCount`, `mCreaturesKilledCount` | 490 Nüsse verbraucht und 186 Kills über 12 Typen, davon 70 normale Hogs | Nein | Hoch als Weltzähler nach Gegenstands- bzw. Kreaturenklasse |
| Slugs, Somersloops und Mercer-Sphären | Gegenstandsschlüssel in `mItemsPickedUp` | 47 blaue, 19 gelbe und 5 violette Slugs sowie 2 Somersloops und 9 Mercer-Sphären | Teilweise | Hoch als Summe der aufgehobenen Stücke |
| Festplatten und Absturzstellen | `mItemsPickedUp`, `mLootedDropPods`, `BP_DropPod_C.mHasBeenLooted`, MAM | 7 aufgehobene Festplatten, davon 1 Spieler A zugeordnet. 7 GUIDs geplünderter Pods und 6 Actors mit Loot-Flag. | Teilweise für aufgehobene Festplatten | Drei separate Zählungen. 2 MAM-Analysen warten auf Rezeptwahl. |
| Brocken und Rohstoffe | `BP_ResourceDeposit_C` und `mItemsPickedUp` | 618 Deposit-Actors, 42 mit `mIsEmptied` und ein Beispiel mit 56 Restmenge. 469 Stein im Aufhebezähler, davon 371 bei Spieler A. | Teilweise für aufgehobene Rohstoffe | Der Deposit-Zustand gilt der Welt. Der Stein-Zähler erfasst Stückzahlen. |
| Entfernte Weltobjekte | `FGScannableSubsystem.mDestroyedPickups` und Level-Referenzlisten | 113 Pickup-GUIDs. In den Referenzlisten u. a. 9 `BP_MercerShrine_C`, 5 `BP_Crystal_C`, 4 `BP_Crystal_mk2_C` und 1 `BP_Crystal_mk3_C`. | Nein | Hoch für Listenlängen. Für Typ und Gesamtquote braucht es Weltreferenzen, GUIDs und Deduplizierung. |
| Sink-Punkte und Stufen | `FGResourceSinkSubsystem.mTotalPoints` (`Int64[]`), `mCurrentPointLevels` (`Int[]`) | Punkte [13.567.382, 147.000], Stufen [114, 28] in Save-Reihenfolge | Nein | Hoch für beide Kanäle. Stufen und Couponbestand sind eigene Größen |
| Phasen, Meilensteine und Forschung | `BP_GamePhaseManager_C`, `BP_SchematicManager_C`, `BP_ResearchManager_C`, `FGRecipeManager` | Phase 2, Zielphase 3, Tier 6. 27 Progressions-Schematics, 55 MAM-Knoten und 405 Rezepte. | Nein | Hoch für gespeicherte Freischaltungen. Kategorien folgen aus den Assetpfaden. |
| Fahrzeuge und Fahrzeuglogistik | `BP_Tractor_C`, `BP_Explorer_C`, `Build_TruckStation_C`, `Build_VehiclePath_Tractor_C` | 8 Traktoren, 1 Explorer, 11 Lkw-Stationen, 139 Traktor-Pfadsegmente | Teilweise | Hoch für Actors. Ein Traktor hat `mOwningPlayerState`. Der Stationsersteller steht in `BuiltBy`. |
| Züge, Drohnen und Teleporter | Histogramme für Actors und Lightweight-Instanzen, `BP_RailroadSubsystem_C` | 0 Lokomotiven, Waggons, Drohnen oder Portal-Actors. Eisenbahn-Subsystem ohne Properties. | Nein für diesen Save | Hoch für die geprüften Klassen im Snapshot |
| Dimensionales Depot | `FGCentralStorageSubsystem`, `Char_Player_C.mUploadInventory`, `mUploadTimer` | Subsystem ohne gespeicherte Properties. 4 leere Upload-Inventare und Timer −1. | Ja für die Upload-Warteschlange | Kein globaler Depotbestand oder Upload-Gesamtzähler in diesem Save beobachtet |
| Netzwerk und Stromzustand | `FGPowerCircuit`, `FGPowerInfoComponent` | 8 Stromkreise, 468 Komponenten mit `mTargetConsumption` und 40 mit `mDynamicProductionCapacity` | Nein | Hoch für den gespeicherten Zustand |
| Maschinenauslegung und Produktivität | `mCurrentRecipe`, `mCurrentPotential`, `mLastProductivityMeasurementDuration`, `mLastProductivityMeasurementProduceDuration` | 312 Maschinen mit 34 Rezepten, 50 davon mit Betonrezept. Beim Beispiel-Kohlegenerator 300,01 von 300,01 im letzten Fenster. | Ja nach Ersteller der Maschine | Hoch für Konfiguration und Messfenster. Abgeleitete Raten benötigen Rezeptdaten. |
| Erkannte Gegenstandsarten und Gebiete | `BP_GameState_C.mPickedUpItems`, `mVisitedMapAreas`, `BP_PlayerState_C.mVisitedAreas` | Weltweit 27 erfasste Gegenstandsklassen und 11 Gebiete. Spieler B hat 11 persönliche Gebietseinträge. | Ja für Gebiete | Hoch für gespeicherte Referenzen. Mengen kommen aus den separaten Aufhebezählern. |
| Minispiel | `BP_GameState_C.mTetrominoLeaderBoard` → `PlayerInfoHandle`, `Points`, `LevelName`, `PlayerName` | Spieler C 950, Spieler A 614 Punkte | Ja | Hoch für zwei gespeicherte Einträge |
| Todesfälle | `Char_Player_C`, Gesundheitskomponenten, `BP_Crate_C`, Statistik-Subsystem | 7 allgemeine Kisten mit `mCrateType` | Nein | Kisten liefern keine belastbare Todeszahl |

Die Item-IDs für die Slugs sind `Desc_Crystal_C`, `Desc_Crystal_mk2_C` und `Desc_Crystal_mk3_C`. `Desc_WAT1_C` ist der Somersloop, `Desc_WAT2_C` die Mercer-Sphäre. Die geladenen Welt-Actors liefern eine andere Sicht. Im Histogramm stehen 129, 81 und 52 Slug-Actors sowie 25 `BP_WAT1_C`, 71 `BP_WAT2_C` und 71 `BP_MercerShrine_C`. Diese Zahlen erfassen serialisierte Actors und sind kein Nenner für den Anteil aller Funde. [Item-Klassen](https://satisfactory.wiki.gg/wiki/Template:DocsItems.json) · [Somersloop](https://satisfactorybase.com/wiki/collectibles/somersloops) · [Mercer-Sphäre](https://satisfactorybase.com/wiki/collectibles/mercer-spheres) · [Serialisierung von Collectibles](https://github.com/etothepii4/satisfactory-file-parser/blob/main/GUIDE.md)

## Spielerobjekte und Profilzuordnung

Vier Cache-Zeilen, vier PlayerStates und vier Pawns stimmen über `mPlatformPlayerInfoHandle`, `mOwnedPawn` und `Char_Player_C.mPlayerInfoHandle` überein. A–D stehen in diesem Bericht für die Cache-Indizes 0–3. Im Save haben A, B und D den Servicewert 6 und C den Wert 1. Die Cache-Zeilen enthalten in dieser Reihenfolge 2, 2, 1 und 2 Plattform-Einträge. `CachedPlayerInfo` enthält `LastSeenPlatformName` (Name) und `PerPlatformInfo` (Struct-Array). Darin liegen `PlayerName` und `DisplayPictureURL` (Strings, URLs hier leer) und `UniqueNetId` (Struct). Der Pawn trägt zusätzlich einen gespeicherten Namens-String.

Für eine IBSO-Zuordnung braucht es eine bestätigte Verknüpfung eines Spielkontos mit einer `profiles.id`. Dazu im geschützten Bereich einen stabilen Schlüssel wie Plattform plus verifizierte Account-ID abgleichen und mehrere Plattform-Einträge desselben Kontos berücksichtigen. Anzeigenamen, Cache-Indizes, Objektpfade und A–D eignen sich nicht als dauerhafte Profil-IDs. Unbekannte Zuordnungen müssen beim Import erhalten bleiben. Jede veröffentlichte Inventar- oder Positionsansicht setzt eine Entscheidung zur Sichtbarkeit dieser Spielerdaten voraus.

### `BP_PlayerState_C` und `Char_Player_C`

Die folgenden Tabellen listen die Vereinigung aller beobachteten Properties der vier PlayerStates und vier Pawns. Unreal-Typen sind verkürzt, etwa „Int“ für `IntProperty` und „Ref“ für `ObjectProperty`. Jede dieser Eigenschaften ist pro Spieler gespeichert. Die letzte Spalte nennt die belegte Präsenz im Snapshot.

| Feld am PlayerState | Typ | Beispielwert | Vorhanden |
| --- | --- | --- | --- |
| `mBuildableSubCategoryDefaultMatDesc` | Array von Structs | 12 Einträge, z. B. Kategorie Wände mit leerer Materialreferenz | A–D |
| `mClientIdentityInfo` | `ClientIdentityInfo`-Struct | Felder `offlineId` und `accountIds`, Werte ausgeblendet | A–D |
| `mCustomColorData` | `FactoryCustomizationColorSlot`-Struct | Spieler B mit glänzendem Finish und Rotkanal ca. 0,453 | B, C |
| `mFavoriteShopSchematics` | Array von Refs | 2 Einträge, u. a. Öffnung für Förderband | A |
| `mHasReceivedInitialItems` | Bool | Wahr | A–D |
| `mLastSafeCharacterLocation` | Vector-Struct | Spieler A, ca. (−246.745, −56.584, 2.308) cm | A, C |
| `mMaterialSubCategoryDefaultMatDesc` | Array von Structs | 3 Einträge, z. B. Böden mit Standard-Fundamentmaterial | A–D |
| `mNumObservedInventorySlots` | Int | 54 | A–D |
| `mOpenedWidgetsPersistent` | Array von Refs | 57, 7, 44, 2 Einträge für A–D mit möglichen Mehrfachnennungen | A–D |
| `mOwnedPawn` | Ref | Spieler A → zugehöriger `Char_Player_C` | A–D |
| `mPlatformPlayerInfoHandle` | `PlayerInfoHandle`-Struct | Spieler A mit Service 6 und Index 0 | A–D |
| `mPlayedMessages` | Array von Refs | 136, 144, 116, 122 Einträge für A–D, darunter ADA-Meldungen zu Forschung und Funden | A–D |
| `mPlayerCustomizationData` | `PlayerCustomizationData`-Struct | Helm, Farben und Buildgun-Skin, z. B. gestreifter Skin bei Spieler A | A–D |
| `mPlayerHotbars` | Array von Refs | 10 `FGPlayerHotbar`-Referenzen je Spieler | A–D |
| `mPlayerRules` | `PlayerRules`-Struct | `HasInitialized = true` | A–D |
| `mPrivateTodoList` | String | Befüllt, Freitext ausgeblendet | B |
| `mRememberedFirstTimeEquipmentClasses` | Array von Refs | 11 bei Spieler A, u. a. Ressourcenscanner | A–D |
| `mShoppingListComponent` | Ref | Je eine Komponente | A–D |
| `mShoppingListSettings` | `ShoppingListSettings`-Struct | `Size` (Float) = 450 bei Spieler A | A–D |
| `mVisitedAreas` | Array von Refs | 7, 11, 7, 7 Einträge für A–D, u. a. Rocky Desert | A–D |

Je PlayerState gibt es außerdem das klassenspezifische `PlayerSpecialProperties.flag = 241` und 38 Trailer-Bytes, die die Parser-Version für dieses Flag nicht dekodiert. Die Aussagen zu Feldpräsenz gelten für die dekodierten Daten. Sichtbare Hinweise auf individuelle Spielzeit, Todeszahl oder abgeschlossene Meilensteine gibt es dort nicht.

| Feld am Pawn | Typ | Beispielwert | Vorhanden |
| --- | --- | --- | --- |
| Actor-Transform | Translation, Quaternion, Skalierung | Spieler A bei ca. (−246.745, −56.584, 2.398) cm mit Maßstab (1, 1, 1) | A–D |
| `mPlayerInfoHandle` | `PlayerInfoHandle`-Struct | 6, 0 bei Spieler A | A–D |
| `mCachedPlayerName` | String | Spieler A (anonymisiert) | A–D |
| `mCachedPlayerCustomizationData` | Struct | Spieler A mit gestreiftem Buildgun-Skin sowie Helm, Farben und Trinket | A–D |
| `mInventory`, `mUploadInventory` | je Ref | Spieler A → Hauptinventar (54 Stacks oder leere Slots) und leere Upload-Komponente | A–D |
| `mArmsEquipmentSlot`, `mBackEquipmentSlot`, `mBodyEquipmentSlot`, `mHeadEquipmentSlot`, `mLegsEquipmentSlot` | je Ref | Fünf Equipment-Komponenten je Pawn | A–D |
| `mBuildGun`, `mResourceMiner`, `mResourceScanner`, `mHealthComponent` | je Ref | Je ein Objekt der entsprechenden Klasse pro Pawn | A–D |
| `mHolsteredEquipmentIndex` | Int | 1 | A |
| `mLastSafeGroundPositionLoopHead` | Int | 1 bei Spieler A | A–C |
| `mLastSafeGroundPositions` | Mehrfach-Property aus Vector-Structs | 3 Positionseinträge bei Spieler A | A–D |
| `mLastSafeLoadLocation` | Vector-Struct | Spieler A, ca. (−246.745, −56.584, 2.308) cm | A–D |
| `mUploadTimer` | Float | −1 | A–D |

### Verbundene Komponenten und Ausrüstung

| Klasse | Alle in den verbundenen Objekten beobachteten Properties mit Typ und Beispiel | Pro Spieler |
| --- | --- | --- |
| `FGInventoryComponent` | `mAdjustedSizeDiff` (Int), `mAllowedItemDescriptors` (Ref-Array), `mArbitrarySlotSizes` (Int-Array) und `mInventoryStacks` (Struct-Array mit `Item`-Struct und `NumItems` als Int, z. B. 100 Treibstoff bei A). Die vier Upload-Komponenten sind ohne Properties. | Ja, über Pawn |
| `FGInventoryComponentEquipment` | `mActiveEquipmentIndex` (Int, z. B. 2), `mAdjustedSizeDiff` (Int, z. B. 4), `mAllowedItemDescriptors` (Ref-Array), `mArbitrarySlotSizes` (Int-Array), `mInventoryStacks` (Struct-Array, bis zu fünf Einträge in den Beispielen), `mEquipmentInSlot` (Ref), `mSlottedInEquipments` (Ref-Array) | Ja, 20 Komponenten |
| `FGInventoryComponentTrash`, `FGHealthComponent` | Je vier Komponenten ohne dekodierte Properties | Ja für Komponentenpräsenz |
| `FGPlayerHotbar`, `FGRecipeShortcut`, `FGEmoteShortcut` | `mShortcuts` (Ref-Array) in 40 Hotbars. `mRecipeToActivate` (Ref, z. B. Förderband Mk.3) und `mShortcutIndex` (Int, z. B. 2) bei 29 Rezept-Shortcuts. `mEmoteToActivate` (Ref, z. B. Herz) bei vier Emote-Shortcuts. | Ja, über Hotbar |
| `FGShoppingListComponent` | `mShoppingListBlueprints` (Struct-Array) in einer von vier Komponenten, mit `Amount` (Int) = 12 und ausgeblendetem `BlueprintName` (String) | Ja |
| `Equip_JetPack_C`, `Equip_Chainsaw_C` | Jetpack mit `mCurrentFuel` (Float, z. B. 1), `mCurrentFuelType` und optional `mSelectedFuelType` (Int, z. B. 2). Kettensäge mit `mEnergyStored` (Float, z. B. 398,79). | Ja, über Equipment-Slot |
| `Equip_NobeliskDetonator_C`, `Equip_RebarGun_Projectile_C`, `Equip_ObjectScanner_C` | Waffen mit `mCurrentAmmoCount` (Int, z. B. 1), `mCurrentAmmunitionClass` und `mDesiredAmmoClass` (Refs, z. B. Nobelisk). Scanner mit `mCurrentScannableDescriptor` (Ref). | Ja, über Equipment-Slot |
| Weitere Ausrüstung | Keine dekodierten Properties bei den verbundenen Buildguns, Verbrauchsgegenstands-Actors, Bechern, Stelzen, tragbaren Minern bzw. deren Dispenser, Ressourcenscannern, Schlagwaffen und Ziplines | Ja für die Ausstattung |

## Gebäude und Bauzähler

### Ersteller einzelner Instanzen

Reguläre Actors speichern `BuiltBy` als `StructProperty<PlayerInfoHandle>`. Lightweight-Version 4 speichert `builtBy` direkt im Instanzblock. Beide liefern Servicewert und Cache-Index. Die Probe bezieht nur aktive Lightweight-Instanzen ein. `0:-1` kam dort 3.683-mal vor und löst keinen Spieler auf. Die 320 übrigen nicht zugeordneten regulären Objekte haben keinen auswertbaren `BuiltBy`-Handle. Die Zählung verwendet den Buildable-Filter der Grundprobe, der auch Objekte außerhalb der alltagssprachlichen Kategorie „Gebäude“ erfasst.

| Klasse / Zählmenge | Spieler A | Spieler B | Spieler C | Spieler D | Ohne Zuordnung | Gesamt |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Regulär, alle geprüften Buildables | 4.152 | 3.248 | 4.929 | 29 | 320 | 12.678 |
| Lightweight, alle aktiven Instanzen | 7.843 | 4.530 | 8.103 | 38 | 3.683 | 24.197 |
| `Build_Foundation_Concrete_8x1_C` (Lightweight) | 1.006 | 618 | 426 | 0 | 1.238 | 3.288 |
| `Build_ConveyorBeltMk3_C` | 759 | 464 | 950 | 8 | 0 | 2.181 |
| `Build_ConstructorMk1_C` | 67 | 16 | 88 | 1 | 0 | 172 |
| `Build_GeneratorCoal_C` | 0 | 40 | 0 | 0 | 0 | 40 |

Für die vier Beispieltypen ist **der Ersteller belegt**, sofern der Handle befüllt ist. Ein separates Besitzer-, Erstellungsdatum- oder Bauzeitfeld wurde in diesen Typen nicht gefunden. Das einzige beobachtete `mOwningPlayerState` unter den regulären Buildable-Kandidaten gehört zu einem Traktor. Es beschreibt eine eigene Besitzrelation und lässt sich nicht auf Fabrikgebäude übertragen. `mTimeSinceStartStopProducing` ist eine Betriebsvariable, beim Beispielgenerator mit ungefähr 3,4 × 10³⁸ gespeichert.

| Typ | Vollständige Property-Liste der Beispielinstanz und Belege |
| --- | --- |
| Betonfundament 8×1 | Lightweight-Felder `transform`, `primaryColor`, `secondaryColor`, `usedSwatchSlot`, `usedPattern`, `usedMaterial`, `usedSkin`, `usedPaintFinish`, `patternRotation`, `usedRecipe`, `blueprintProxy`, `instanceSpecificData`, `builtBy`. Beispiel mit Rezept `Recipe_Foundation_Concrete_8x1_C`, Musterrotation 0, ohne gültige Zusatzstruktur und mit Handle 6:0 (A). |
| Förderband Mk.3 | `BuiltBy`, `mBuiltWithRecipe`, `mColorSlot`, `mConveyorChainActor`, `mCustomizationData`, `mSplineData`. Beispiel mit Handle 1:2 (C), zwei Komponenten und einem referenzierten Chain-Actor. |
| Konstruktor Mk.1 | `BuiltBy`, `mBuiltWithRecipe`, `mCurrentManufacturingProgress`, `mCurrentProductivityMeasurementDuration`, `mCurrentRecipe`, `mCustomizationData`, `mInputInventory`, `mInventoryPotential`, `mLastProductivityMeasurementDuration`, `mLastProductivityMeasurementProduceDuration`, `mOutputInventory`, `mPowerInfo`, `mProductivityMonitorEnabled`, `mTimeSinceStartStopProducing`. Beispiel mit Drahtrezept, Fortschritt ca. 0,0031, acht Komponenten und Handle 6:1 (B). Bei anderen Konstruktoren zusätzlich `mColorSlot`, `mCurrentPotential` und `mPendingPotential`. |
| Kohlegenerator | `BuiltBy`, `mBuiltWithRecipe`, `mColorSlot`, `mCurrentFuelAmount`, `mCurrentFuelClass`, `mCurrentProductivityMeasurementDuration`, `mCurrentProductivityMeasurementProduceDuration`, `mCurrentSupplementalAmount`, `mCustomizationData`, `mFuelInventory`, `mHasFuelCached`, `mHasSupplementalCached`, `mInventoryPotential`, `mIsProducing`, `mLastProductivityMeasurementDuration`, `mLastProductivityMeasurementProduceDuration`, `mPowerInfo`, `mProductivityMonitorEnabled`, `mTimeSinceStartStopProducing`. Beispiel mit Kohle, `mCurrentFuelAmount ≈ 265,63`, `mIsProducing = true`, sieben Komponenten und Handle 6:1 (B). |

Bei den regulären Stichproben liefert der Actor-Header zusätzlich Transform und Komponentenverweise. Für die Beispiele sind keine verbleibenden Trailer-Daten vorhanden. `statistics.regularBuildableFields` enthält Feldhäufigkeiten für die Stichprobentypen sowie Zuordnungskandidaten für die übrigen regulären Buildables.

### Kumulierte Bau- und Abrisszählung

In `mActorsBuiltCount` gibt es pro Klasse `Current`, `CurrentMax`, `Total`, `TotalDismantled` (je Int64) und die Maps `BuiltPerPlayer` und `DismantledPerPlayer` mit PlayerState-Referenzen und Int64-Zählern. Beim Konstruktor sind es **390 gebaut, 218 abgerissen, 172 aktuell und Typ-Maximum 173**. Spieler A sind 105 Bau- und 35 Abrissvorgänge zugeordnet.

Klassenübergreifend weisen die Maps Spieler A 18.069 Bau- und 1.785 Abrissvorgänge und Spieler C je einen Vorgang zu. Bei 35.189 Bau- und 4.737 Abrissvorgängen ist der Spielerschlüssel leer. Auch die 18 Handwerks- und 22 Aufhebeeinträge können wiederholt leere Schlüssel haben. Leere Schlüssel in der Probe gemeinsam als „ohne Zuordnung“ zählen. Ihre Reihenfolge und der amtierende Ersteller einer vorhandenen Instanz können keinen fehlenden historischen Verweis ersetzen.

Der Histogrambestand und `Current` sind unterschiedliche Messungen. Beim Band Mk.3 stehen 2.181 Actors im Histogramm und 2.164 in `Current`. Beim Betonfundament 8×1 stehen 3.288 aktive Instanzen 2.614 in `Current` gegenüber. Für den sichtbaren Snapshot daher den Instanzbestand verwenden. Die Spielzähler separat anzeigen, solange Ausnahmen und Zählzeitpunkte unklar sind.

## Forschung und Meilensteine

- **HUB:** `mPurchasedSchematics` ist ein geordnet serialisiertes Array aus 158 Klassenreferenzen. Darunter sind 6 Tutorial- und 27 Progressions-Schematics, 55 MAM-Knoten, 60 Shop-Freischaltungen und 5 Alternativ-Schematics. Der Rest sind andere Freischaltungen. Das Array enthält weder Spieler noch Zeitstempel. Die Abfolge im Array ist beobachtbar, ihre Bedeutung als erfolgreiche Kaufchronologie ist unbelegt. `mLastActiveSchematic` verweist auf `Schematic_5-2_C`. `mShipLandTimeStampSave ≈ −1994,06` ist ein Manager-Feld, das keine Zuordnung zu einzelnen Käufen liefert.
- **MAM:** `mIsActivated = true`, 10 freigeschaltete Bäume, `mLastUsedHardDriveID = 5`. `mUnclaimedHardDriveData` enthält die Festplatten-IDs 4 und 5, je zwei Rezeptoptionen und je null ausgeführte Rerolls. Das ist der Zustand der ausstehenden Auswahl. Der Save liefert hier keinen Abschlusszeitpunkt, keinen Käufer und keinen aktiven Forschungs-Timer. `FGRecipeManager` speichert 405 verfügbare Rezepte, davon 7 per Pfad als Alternativrezepte erkannt. Dieser Filter misst etwas anderes als die 5 gekauften Alternativ-Schematics.
- **Weltraumlift:** `mCurrentGamePhase` und `mTargetGamePhase` stehen auf Phase 2 und 3. `mIsSpaceElevatorBuilt = true`. `BP_ProjectAssembly_C` hat die Referenz `mSpaceElevator`. Daraus folgen kein Spielerbeitrag und kein Zeitpunkt der Phasenübergabe.
- **Persönlicher Fortschritt:** Besuchte Gebiete, abgespielte ADA-Meldungen, Favoriten, Ausrüstungs-Erstkontakte und Hotbars sind pro Spieler gespeichert. Eine ADA-Meldung über eine Freischaltung belegt, dass die Meldung beim Spieler gespeichert ist. Sie belegt keine Kaufhandlung.

## Vergleich mit dem Spiel

Die Spielanzeigen wurden anhand der verlinkten Spiel- und Formatdokumentation abgeglichen. Der echte Save wurde nur mit der Probe ausgewertet. Die Anzeige desselben Saves im laufenden Spiel wurde nicht geprüft.

| Anzeige | Entsprechung im Save |
| --- | --- |
| Codex mit Ein- und Ausgaberaten je Rezept | Der Save liefert Rezeptreferenzen, Freischaltungen und teilweise Takt/Produktivitätsdaten pro Maschine. Nennraten pro Minute stammen aus dem versionspassenden Rezeptkatalog. Eine weltweite gemessene Produktionsübersicht wurde nicht als Tabelle gefunden. Eine externe Kartenübersicht kann Raten aus Maschinen und Rezepten ableiten. [Codex](https://satisfactory.wiki.gg/wiki/Codex) · [Externe Karten- und Statistikwerkzeuge](https://satisfactory.wiki.gg/wiki/Online_tools) |
| Produktivitätsanzeige in der Maschine | Letztes Messfenster und Dauer der Produktion im Fenster sind im Save vorhanden. Beim geprüften Draht-Konstruktor waren es 0 von rund 300,01, beim Kohlegenerator rund 300,01 von 300,01. Der Quotient dient als Näherung für das jeweilige Fenster. Daraus folgen weder aktuelle Stückzahlen pro Minute noch eine Verlaufskurve. [Produktivitätsanzeige](https://satisfactory.wiki.gg/wiki/Productivity_Display) |
| Förderband-Durchsatzmonitor | Das Spiel zeigt eine Zeitreihe am Monitor. Im Save wurden Bandgeometrie und Chain-Actors gefunden, aber kein Monitor-Actor und keine entsprechende Messreihe. Bandbelegung und Nenngeschwindigkeit reichen für die Rekonstruktion einer Messreihe nicht aus. [Durchsatzmonitor](https://satisfactory.wiki.gg/wiki/Conveyor_Throughput_Monitor) |
| Stromgraph | Die Anzeige im Spiel umfasst Netzleistung, Verbrauch, Kapazität und Speicher. Save-Quellen sind Kreiszuordnung und Einzelwerte der PowerInfo-Komponenten. Ein serialisierter Graph wurde in diesen Klassen nicht gefunden. [Stromgraph](https://satisfactory.wiki.gg/wiki/Power#Overview) |
| AWESOME Sink und Couponanzeige | Punkte und Stufen liegen als je zwei Werte vor. Ein Sink-Actor referenziert zusätzlich `mCouponInventory`. Ein Verlauf wurde im Sink-Subsystem dieses Saves nicht gefunden. [AWESOME Sink](https://satisfactory.wiki.gg/wiki/AWESOME_Sink) |
| HUB, MAM und Hub-Minispiel | Freischaltungen und ausstehende Festplattenwahl sind persistent. `mTetrominoLeaderBoard` speichert die personenbezogenen Punkte. Die HUB-Sicherheitsanzeige für Tage seit der letzten Rückkehr erlaubt keinen Rückschluss auf die Zahl der Todesfälle. [HUB](https://satisfactory.wiki.gg/wiki/HUB) · [MAM](https://satisfactory.wiki.gg/wiki/MAM) · [Minispiel](https://satisfactory.wiki.gg/wiki/FICSIT_Productive_Packer_Deluxe) |

## Was nicht geht

- **Vollständige Bau- und Abrissrangliste je Person.** Ein Großteil der historischen Zählmengen hat leere Schlüssel, und der Instanzbestand hat unzuordenbare Handles. Beide Quellen zeigen unterschiedliche Sachverhalte.
- **Spielerbezogene Meilensteinchronik.** Die Manager-Arrays speichern Pfade und Zustände ohne Käufer oder Zeit je Freischaltung. Ein punktueller Spielstand liefert auch keine Eintrittszeiten für die beobachteten Zustände.
- **Spielzeit, Tode, zurückgelegte Strecke oder Kills je Spieler.** Die Zeit gilt der Welt, Kreaturenkills sind nach Typ gruppiert. Pawn-Positionen und Kisten liefern Zustände ohne lückenlose Ereignishistorie.
- **Exakte Gesamtquote der Welt-Sammelobjekte oder Fundort-Rangliste.** Der Aufhebezähler erfasst Mengen, die Scan-Sets erfassen GUIDs und die Level-Referenzen erfassen einzelne Actors. Ein versionspassender Weltkatalog und ein Abgleich der Identitäten fehlen.
- **Historischer automatisierter Durchsatz, Stromverlauf oder Liefermengen pro Route und Spieler.** Die vorhandenen Rezept-, Betriebs- und Transportdaten beschreiben Konfiguration und einzelne Fenster. Für Zeitreihen braucht es mehrere aufeinanderfolgende Messungen oder Telemetrie.

## Die zehn interessantesten Statistiken für die Seite

| Nr. | Statistik | Aufwand |
| ---: | --- | --- |
| 1 | Aktuelle Bauobjekte je Spieler und Typ inklusive „ohne Zuordnung“ | Mittel. Zwei Instanzformate und Profilzuordnung verbinden. |
| 2 | Weltweite Bau- und Abrisssumme pro Typ, mit ausgewiesener Zuordnungsquote | Mittel. Maps und Int64-Werte auswerten, leere Schlüssel mitzählen. |
| 3 | Weltraumliftphase, Tier und HUB-Meilensteine | Niedrig. Vorhandene Snapshot-Auswertung und Spielkatalog nutzen. |
| 4 | MAM-Bäume, Forschungsknoten und Festplatten mit ausstehender Wahl | Niedrig. Pfade auflösen und Zwischenzustand anzeigen. |
| 5 | Aufgehobene Slugs, Somersloops, Sphären und Festplatten mit Anteil ohne Spieler | Mittel. Item-Mengen, Scan-Zustand und Fundorte getrennt interpretieren. |
| 6 | Persönliches Inventar und Ausrüstung als Snapshot | Mittel. Pawn- und Komponentenreferenzen auflösen, Sichtbarkeit berücksichtigen. |
| 7 | Sink-Punkte und Stufen | Niedrig. Beide Kanäle benennen, Int64-Präzision erhalten. |
| 8 | Konfigurierte Rezepte sowie Nennproduktion und -verbrauch je Werkstoff | Hoch. Rezeptkatalog, Maschinenzustand, Takt und Verstärkung zusammenführen. |
| 9 | Traktoren, Stationen und ihr Standort | Mittel. Actor- und Stationsreferenzen für Kartenanzeige und Fahrzeugbestand verbinden. |
| 10 | HUB-Minispiel-Punktestand | Niedrig nach Profilzuordnung. Die Tabelle enthält bereits Punkte und Spieler-Handles. |

## Laufzeit und Speicher

Messung auf dem IBSO-VPS mit Node 24.23.0, Batches von 1.000 Objekten, `--statistics --include-unlock-ids`. Der Save hat **3.043.258 Byte**, der dekomprimierte Body **55.983.254 Byte**. Die gemessene Statistik-Auswertung benötigte **2,70 s** bis zum aufgebauten Bericht. Davon entfielen 0,31 s auf Inflate, 2,32 s auf Objektlesen samt Erfassung und 0,07 s auf den Berichtsaufbau. Mit Node-Start, JSON-Schreiben und Prozessende waren es **3,03 s**. Stichprobenmaximum **477,6 MiB RSS**, **156,3 MiB genutzter JS-Heap**. `/usr/bin/time -v` meldete **494.576 KiB maximales RSS**. Der Parser meldete keine Warnungen. Der Batch-Modus hält den dekomprimierten Body vollständig im Speicher. Die Messung gilt für diesen Save und einen Lauf.

## Offene Fragen

- Wann verlieren historische Statistiken ihren PlayerState-Verweis? Ein kontrollierter Mini-Save mit zwei Spielern und bekannten Aktionen vor und nach Disconnect, Save und Reload kann das klären.
- Warum unterscheiden sich `Current` und Actor-/Lightweight-Inventur bei Bändern und Fundamenten? Ein Testszenario mit Zoop, Umbau, Blueprint und Abriss könnte die Zählregeln trennen.
- Lässt sich die Reihenfolge von `mPurchasedSchematics` in einem kontrollierten Meilenstein-Test reproduzierbar einem Kaufablauf zuordnen? Wie speichert das Spiel einen **laufenden** MAM-Timer?
- Wie lassen sich Scan-GUIDs und Level-Referenzen zuverlässig gegen den Weltkatalog dieses Builds abgleichen, einschließlich unterschiedlicher Referenzen auf denselben Fundort?
- Welches Format speichert ein Save mit befülltem dimensionalem Depot, Portal, Drohne, aktivem Durchsatzmonitor und mehreren Zugverbindungen?
- Welche Versionsunterschiede gelten für Handle-Formate, optionale Produktivitätsfelder und den nicht dekodierten PlayerState-Trailer?
