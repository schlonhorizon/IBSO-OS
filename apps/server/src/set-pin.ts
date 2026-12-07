import { pinLoginSchema } from "@ibso/shared";
import { setStartPin } from "./core/auth/pins.ts";
import { databaseDirectory, initializeDatabase } from "./db/client.ts";

async function main() {
  const [slug, pin] = process.argv.slice(2);
  const input = pinLoginSchema.safeParse({ slug, pin });
  if (!input.success || process.argv.length !== 4) {
    console.error(
      "Aufruf: pnpm --filter server set-pin <slug> <4-stellige PIN>",
    );
    process.exitCode = 1;
    return;
  }

  const { db, sqlite } = initializeDatabase(
    databaseDirectory(process.env.NODE_ENV !== "production"),
  );
  try {
    const updated = await setStartPin(db, input.data.slug, input.data.pin);
    if (!updated) {
      console.error("Anmeldeprofil nicht gefunden.");
      process.exitCode = 1;
      return;
    }
    console.log(
      updated.pinMustChange
        ? "Start-PIN gesetzt. Bei der nächsten Anmeldung ist ein PIN-Wechsel erforderlich."
        : "Gemeinsame PIN gesetzt.",
    );
  } finally {
    sqlite.close();
  }
}

main().catch(() => {
  console.error("Die PIN konnte nicht gespeichert werden.");
  process.exitCode = 1;
});
