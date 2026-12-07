import type { AppDatabase } from "../../db/client.ts";
import { shopItems } from "./schema.ts";

const catalog = [
  { id: "bronze", name: "Bronzerahmen", description: "Erste Ausführung für geprüfte Personalbilder.", price: 12, kind: "frame", value: "bronze" },
  { id: "silver", name: "Silberrahmen", description: "Ausführung für die gehobene Registratur.", price: 25, kind: "frame", value: "silver" },
  { id: "gold", name: "Goldrahmen", description: "Für Personalakten mit besonderer Strahlkraft.", price: 45, kind: "frame", value: "gold" },
  { id: "neon", name: "Neonrahmen", description: "Elektrifizierte Ausführung für das Personalbild.", price: 60, kind: "frame", value: "neon" },
  { id: "hazard", name: "Baustellenrahmen", description: "Gelb-schwarze Kennzeichnung des Personalbilds.", price: 35, kind: "frame", value: "hazard" },
  { id: "inspection", name: "Prüfplakette IBSO 1101", description: "Offizielle Sticker-Grafik als PNG.", price: 8, kind: "download", value: "pruefplakette.png" },
  { id: "mug", name: "IBSO-Diensttasse", description: "Tassen-Mockup als JPEG.", price: 20, kind: "download", value: "diensttasse.jpg" },
  { id: "shirt", name: "IBSO-Dienstshirt", description: "T-Shirt-Mockup als JPEG.", price: 25, kind: "download", value: "dienstshirt.jpg" },
  { id: "mobile", name: "Blaupause fürs Handy", description: "IBSO-Hintergrund im Hochformat.", price: 12, kind: "download", value: "blaupause-handy.png" },
  { id: "desktop", name: "Fachwerk für den Desktop", description: "IBSO-Hintergrund im Querformat.", price: 15, kind: "download", value: "fachwerk-desktop.png" },
  { id: "sick-note", name: "Krankmeldung für Rudolf", description: "Vordruck zur Freistellung bei akuter Schneeschmelze.", price: 10, kind: "print", value: "sick-note" },
  { id: "parking-permit", name: "Mainframe-Parkausweis", description: "Druckvorlage für Zugang zum Stellplatz am Mainframe.", price: 18, kind: "print", value: "parking-permit" },
  { id: "confetti", name: "Konfetti", description: "Einmalige Konfettifreigabe für den nächsten Login.", price: 15, kind: "confetti" },
  { id: "name-blue", name: "Namensfarbe Signalblau", description: "Färbt deinen Namen im Profil und Feed.", price: 32, kind: "name-color", value: "blue" },
  { id: "name-orange", name: "Namensfarbe Dienstorange", description: "Färbt deinen Namen im Profil und Feed.", price: 32, kind: "name-color", value: "orange" },
  { id: "name-green", name: "Namensfarbe Prüfgrün", description: "Färbt deinen Namen im Profil und Feed.", price: 32, kind: "name-color", value: "green" },
  { id: "employee", name: "Mitarbeiter des Monats", description: "Persönliches Zertifikat mit Amtstitel und Normenzahl.", price: 75, kind: "print", value: "employee" },
  { id: "spotlight", name: "Eigene Tafel", description: "Dein Text auf einer IBSO-Tafel für 24 Stunden.", price: 100, kind: "spotlight" },
] as const satisfies readonly (typeof shopItems.$inferInsert)[];

export function seedCatalog(db: AppDatabase) {
  db.transaction((tx) => {
    for (const item of catalog) {
      // Preserve additional data-only articles and propagate catalog price changes.
      const { id, ...details } = item;
      tx.insert(shopItems).values(item)
        .onConflictDoUpdate({ target: shopItems.id, set: { ...details, value: "value" in details ? details.value : null } })
        .run();
    }
  });
}
