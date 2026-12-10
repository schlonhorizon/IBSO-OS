import { rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { ServerModule } from "../../modules.ts";
import { werkDeliveries, werke, werkPositions } from "./schema.ts";
import { mediaDirectory } from "./service.ts";

export { router } from "./routes.ts";

export const manifest = {
  id: "werke",
  subscriptions: {
    "admin.reset_requested"(event, db) {
      if (event.data.area !== "werke" && event.data.area !== "all") return;
      db.delete(werkDeliveries).run();
      db.delete(werkPositions).run();
      db.delete(werke).run();
      // Die Löschung läuft in der Reset-Transaktion. Die Titelbilder gehen erst
      // nach deren Abschluss weg und nur, wenn kein Werk mehr existiert; bei
      // einem Rollback bleiben Datensätze und Dateien zusammen erhalten.
      const dataDir = dirname(resolve(db.$client.name));
      queueMicrotask(() => {
        if (db.select({ id: werke.id }).from(werke).limit(1).get()) return;
        rmSync(mediaDirectory(dataDir), { recursive: true, force: true });
      });
    },
  },
} satisfies ServerModule;
