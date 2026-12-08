import {
  coinRules,
  loginEffectProducts,
  type PersonalField,
  personalTextMaxLength,
  skinProducts,
} from "@ibso/shared";
import type { AppDatabase } from "../../db/client.ts";
import { shopItems } from "./schema.ts";

const downloadPersonalFields: PersonalField[] = [
  {
    key: "includeName",
    label: "Meinen Namen aufdrucken",
    type: "boolean",
    defaultValue: true,
  },
  {
    key: "includeTitle",
    label: "Aktuelle Wohlstandsstufe aufdrucken",
    type: "boolean",
    defaultValue: true,
  },
];

const catalog = [
  {
    id: "bronze",
    name: "Bronzerahmen",
    description: "Erste Ausführung für geprüfte Personalbilder.",
    price: coinRules.prices.bronze,
    kind: "frame",
    value: "bronze",
    personal: null,
  },
  {
    id: "silver",
    name: "Silberrahmen",
    description: "Ausführung für die gehobene Registratur.",
    price: coinRules.prices.silver,
    kind: "frame",
    value: "silver",
    personal: null,
  },
  {
    id: "gold",
    name: "Goldrahmen",
    description: "Für Personalakten mit besonderer Strahlkraft.",
    price: coinRules.prices.gold,
    kind: "frame",
    value: "gold",
    personal: null,
  },
  {
    id: "neon",
    name: "Neonrahmen",
    description: "Elektrifizierte Ausführung für das Personalbild.",
    price: coinRules.prices.neon,
    kind: "frame",
    value: "neon",
    personal: null,
  },
  {
    id: "hazard",
    name: "Baustellenrahmen",
    description: "Gelb-schwarze Kennzeichnung des Personalbilds.",
    price: coinRules.prices.hazard,
    kind: "frame",
    value: "hazard",
    personal: null,
  },
  {
    id: "inspection",
    name: "Prüfplakette IBSO 1101",
    description: "Persönliche Sticker-Grafik als PNG.",
    price: coinRules.prices.inspection,
    kind: "download",
    value: "pruefplakette.png",
    personal: downloadPersonalFields,
  },
  {
    id: "mug",
    name: "IBSO-Diensttasse",
    description: "Persönliche Tassen-Grafik als PNG.",
    price: coinRules.prices.mug,
    kind: "download",
    value: "diensttasse.jpg",
    personal: downloadPersonalFields,
  },
  {
    id: "shirt",
    name: "IBSO-Dienstshirt",
    description: "Persönliche T-Shirt-Grafik als PNG.",
    price: coinRules.prices.shirt,
    kind: "download",
    value: "dienstshirt.jpg",
    personal: downloadPersonalFields,
  },
  {
    id: "mobile",
    name: "Blaupause fürs Handy",
    description: "Persönlicher IBSO-Hintergrund im Hochformat als PNG.",
    price: coinRules.prices.mobile,
    kind: "download",
    value: "blaupause-handy.png",
    personal: downloadPersonalFields,
  },
  {
    id: "desktop",
    name: "Fachwerk für den Desktop",
    description: "Persönlicher IBSO-Hintergrund im Querformat als PNG.",
    price: coinRules.prices.desktop,
    kind: "download",
    value: "fachwerk-desktop.png",
    personal: downloadPersonalFields,
  },
  {
    id: "sick-note",
    name: "Krankmeldung",
    description: "Amtlicher Vordruck zur sofortigen Dienstbefreiung.",
    price: coinRules.prices["sick-note"],
    kind: "print",
    value: "sick-note",
    personal: [
      {
        key: "reason",
        label: "Begründung",
        type: "text",
        defaultValue: "Bin 24/7 am Kotzen.",
        maxLength: personalTextMaxLength,
        placeholder: "Bin 24/7 am Kotzen.",
      },
    ],
  },
  {
    id: "parking-permit",
    name: "Mainframe-Parkausweis",
    description: "Druckvorlage für Zugang zum Stellplatz am Mainframe.",
    price: coinRules.prices["parking-permit"],
    kind: "print",
    value: "parking-permit",
    personal: [
      {
        key: "vehicle",
        label: "Fahrzeug",
        type: "text",
        defaultValue: "Werks-LKW · Schlepper · Explorermobil",
        maxLength: personalTextMaxLength,
        placeholder: "z. B. Werks-LKW · Schlepper · Explorermobil",
      },
    ],
  },
  ...Object.entries(loginEffectProducts).map(([id, product]) => ({
    ...product,
    id,
    price: coinRules.prices.loginEffect.once,
    kind: "login-effect" as const,
    value: id,
    personal: null,
  })),
  ...skinProducts.map((skin) => ({
    ...skin,
    price: coinRules.prices[skin.id],
    kind: "skin" as const,
    value: skin.id,
    personal: null,
  })),
  {
    id: "name-blue",
    name: "Namensfarbe Signalblau",
    description: "Färbt deinen Namen im Profil und Feed.",
    price: coinRules.prices["name-blue"],
    kind: "name-color",
    value: "blue",
    personal: null,
  },
  {
    id: "name-orange",
    name: "Namensfarbe Dienstorange",
    description: "Färbt deinen Namen im Profil und Feed.",
    price: coinRules.prices["name-orange"],
    kind: "name-color",
    value: "orange",
    personal: null,
  },
  {
    id: "name-green",
    name: "Namensfarbe Prüfgrün",
    description: "Färbt deinen Namen im Profil und Feed.",
    price: coinRules.prices["name-green"],
    kind: "name-color",
    value: "green",
    personal: null,
  },
  {
    id: "style-marquee",
    name: "Namensstil Lauflicht",
    description:
      "Lässt deinen Namen im Profil und Feed als wandernden Farbverlauf aufleuchten.",
    price: coinRules.prices["style-marquee"],
    kind: "name-style",
    value: "marquee",
    personal: null,
  },
  {
    id: "style-neon",
    name: "Namensstil Neon-Flackern",
    description:
      "Verleiht deinem Namen im Profil und Feed ein dezentes Leuchtröhren-Flackern.",
    price: coinRules.prices["style-neon"],
    kind: "name-style",
    value: "neon",
    personal: null,
  },
  {
    id: "style-gold",
    name: "Namensstil Gold-Glanz",
    description:
      "Zieht einen wandernden Glanzstreifen über deinen Namen im Profil und Feed.",
    price: coinRules.prices["style-gold"],
    kind: "name-style",
    value: "gold",
    personal: null,
  },
  {
    id: "style-festive",
    name: "Namensstil Lichterketten-Blinken",
    description:
      "Wechselt deinen Namen im Profil und Feed behördlich-festlich zwischen Lichtfarben.",
    price: coinRules.prices["style-festive"],
    kind: "name-style",
    value: "festive",
    personal: null,
  },
  {
    id: "style-glitch",
    name: "Namensstil Glitch",
    description:
      "Versetzt kurz und dezent die Farbkanäle deines Namens ohne Versatz im Satzbild.",
    price: coinRules.prices["style-glitch"],
    kind: "name-style",
    value: "glitch",
    personal: null,
  },
  {
    id: "employee",
    name: "Mitarbeiter des Monats",
    description: "Persönliches Zertifikat mit Wohlstandsstufe und Normenzahl.",
    price: coinRules.prices.employee,
    kind: "print",
    value: "employee",
    personal: [
      {
        key: "award",
        label: "Auszeichnung",
        type: "text",
        defaultValue: "Amtliche Auszeichnung der Intergalaktischen Münzstelle",
        maxLength: personalTextMaxLength,
        placeholder: "z. B. Meister der Förderband-Symmetrie",
      },
    ],
  },
  {
    id: "tafel-s",
    name: "Eigene Tafel (Format S)",
    description:
      "Deine gestaltete Durchsage auf dem oberen Mastplatz (Format S) für 24 Stunden.",
    price: coinRules.prices["tafel-s"],
    kind: "spotlight",
    value: "s",
    personal: null,
  },
  {
    id: "spotlight",
    name: "Eigene Tafel (Format M)",
    description:
      "Deine gestaltete Durchsage auf dem mittleren Mastplatz (Format M) für 24 Stunden.",
    price: coinRules.prices.spotlight,
    kind: "spotlight",
    value: "m",
    personal: null,
  },
  {
    id: "tafel-l",
    name: "Eigene Tafel (Format L)",
    description:
      "Deine gestaltete Großtafel auf dem großen Mastplatz (Format L) für 24 Stunden.",
    price: coinRules.prices["tafel-l"],
    kind: "spotlight",
    value: "l",
    personal: null,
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
            personal: details.personal,
          },
        })
        .run();
    }
  });
}
