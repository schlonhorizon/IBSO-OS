import { saveSnapshotSchema } from "@ibso/shared/savegame";
import type { ServerModule } from "../../modules.ts";

import { applyNewSave } from "./service.ts";

export { router } from "./routes.ts";

export const manifest = {
  id: "planer",
  subscriptions: {
    "spielstand.save_uploaded": (event, db) => {
      const { actorId, subjectId, data } = event;
      if (
        actorId === null ||
        subjectId === null ||
        typeof data.uploadedAt !== "string"
      ) {
        throw new Error("Unvollständiges Spielstand-Ereignis.");
      }
      applyNewSave(db, {
        archiveId: subjectId,
        uploadedAt: data.uploadedAt,
        uploadedBy: actorId,
        snapshot: saveSnapshotSchema.parse(data.snapshot),
      });
      return undefined;
    },
  },
} satisfies ServerModule;
