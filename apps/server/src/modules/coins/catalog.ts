import { coinRules } from "@ibso/shared";
import type { AppDatabase } from "../../db/client.ts";
import { shopItems } from "./schema.ts";

const catalog = [
  {
    id: "bronze",
    name: "Bronzerahmen",
    description: "Erste Ausführung für geprüfte Personalbilder.",
    price: coinRules.prices.bronze,
    kind: "frame",
    value: "bronze",
  },
  {
    id: "silver",
    name: "Silberrahmen",
    description: "Ausführung für die gehobene Registratur.",
    price: coinRules.prices.silver,
    kind: "frame",
    value: "silver",
  },
  {
    id: "gold",
    name: "Goldrahmen",
    description: "Für Personalakten mit besonderer Strahlkraft.",
    price: coinRules.prices.gold,
    kind: "frame",
    value: "gold",
  },
  {
    id: "neon",
    name: "Neonrahmen",
    description: "Elektrifizierte Ausführung für das Personalbild.",
    price: coinRules.prices.neon,
    kind: "frame",
    value: "neon",
  },
  {
    id: "hazard",
    name: "Baustellenrahmen",
    description: "Gelb-schwarze Kennzeichnung des Personalbilds.",
    price: coinRules.prices.hazard,
    kind: "frame",
    value: "hazard",
  },
  {
    id: "inspection",
    name: "Prüfplakette IBSO 1101",
    description: "Offizielle Sticker-Grafik als PNG.",
    price: coinRules.prices.inspection,
    kind: "download",
    value: "pruefplakette.png",
  },
  {
    id: "mug",
    name: "IBSO-Diensttasse",
    description: "Tassen-Mockup als JPEG.",
    price: coinRules.prices.mug,
    kind: "download",
    value: "diensttasse.jpg",
  },
  {
    id: "shirt",
    name: "IBSO-Dienstshirt",
    description: "T-Shirt-Mockup als JPEG.",
    price: coinRules.prices.shirt,
    kind: "download",
    value: "dienstshirt.jpg",
  },
  {
    id: "mobile",
    name: "Blaupause fürs Handy",
    description: "IBSO-Hintergrund im Hochformat.",
    price: coinRules.prices.mobile,
    kind: "download",
    value: "blaupause-handy.png",
  },
  {
    id: "desktop",
    name: "Fachwerk für den Desktop",
    description: "IBSO-Hintergrund im Querformat.",
    price: coinRules.prices.desktop,
    kind: "download",
    value: "fachwerk-desktop.png",
  },
  {
    id: "sick-note",
    name: "Krankmeldung für Rudolf",
    description: "Vordruck zur Freistellung bei akuter Schneeschmelze.",
    price: coinRules.prices["sick-note"],
    kind: "print",
    value: "sick-note",
  },
  {
    id: "parking-permit",
    name: "Mainframe-Parkausweis",
    description: "Druckvorlage für Zugang zum Stellplatz am Mainframe.",
    price: coinRules.prices["parking-permit"],
    kind: "print",
    value: "parking-permit",
  },
  {
    id: "confetti",
    name: "Konfetti",
    description: "Einmalige Konfettifreigabe für den nächsten Login.",
    price: coinRules.prices.confetti,
    kind: "confetti",
  },
  {
    id: "name-blue",
    name: "Namensfarbe Signalblau",
    description: "Färbt deinen Namen im Profil und Feed.",
    price: coinRules.prices["name-blue"],
    kind: "name-color",
    value: "blue",
  },
  {
    id: "name-orange",
    name: "Namensfarbe Dienstorange",
    description: "Färbt deinen Namen im Profil und Feed.",
    price: coinRules.prices["name-orange"],
    kind: "name-color",
    value: "orange",
  },
  {
    id: "name-green",
    name: "Namensfarbe Prüfgrün",
    description: "Färbt deinen Namen im Profil und Feed.",
    price: coinRules.prices["name-green"],
    kind: "name-color",
    value: "green",
  },
  {
    id: "employee",
    name: "Mitarbeiter des Monats",
    description: "Persönliches Zertifikat mit Amtstitel und Normenzahl.",
    price: coinRules.prices.employee,
    kind: "print",
    value: "employee",
  },
  {
    id: "spotlight",
    name: "Eigene Tafel",
    description: "Dein Text auf einer IBSO-Tafel für 24 Stunden.",
    price: coinRules.prices.spotlight,
    kind: "spotlight",
  },
] as const satisfies readonly (typeof shopItems.$inferInsert)[];

export function seedCatalog(db: AppDatabase) {
  db.transaction((tx) => {
    for (const item of catalog) {
      // Preserve additional data-only articles and propagate catalog price changes.
      const { id: _id, ...details } = item;
      tx.insert(shopItems)
        .values(item)
        .onConflictDoUpdate({
          target: shopItems.id,
          set: {
            ...details,
            value: "value" in details ? details.value : null,
          },
        })
        .run();
    }
  });
}
