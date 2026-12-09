import type { ArchivedSave } from "./api";

export type Assignment = ArchivedSave["assignments"][number];

/** Profilname, falls zugeordnet, sonst der Spielname. */
export function identityName(
  player: { name: string },
  assignment: Assignment | undefined,
) {
  return assignment?.profile?.name ?? player.name;
}

/** Zusatzzeile: der Spielname, nur wenn ein Profil statt seiner angezeigt wird. */
export function GameNameNote({
  player,
  assignment,
}: {
  player: { name: string };
  assignment: Assignment | undefined;
}) {
  if (!assignment?.profile) return null;
  return (
    <span className="min-w-0 wrap-anywhere text-xs text-fg-dim">
      Spielname: {player.name}
    </span>
  );
}
