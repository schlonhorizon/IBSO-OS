import type { AppDatabase } from "./client.ts";
import { profiles } from "./schema.ts";

const fixedProfiles = [
  { slug: "tom", name: "Tom" },
  { slug: "grill", name: "Grill" },
  { slug: "schlon", name: "Schlon", isAdmin: true },
  { slug: "flxwdns", name: "FlxwDNS" },
  {
    slug: "rudolf",
    name: "Rudolf der Schneemann",
    isFun: true,
    canLogin: false,
  },
];

export function seedProfiles(db: AppDatabase) {
  db.insert(profiles)
    .values(
      fixedProfiles.map((profile) => ({
        ...profile,
        photo: `/team/${profile.slug}.jpg`,
      })),
    )
    .onConflictDoNothing({ target: profiles.slug })
    .run();
}
