import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchLoginProfiles } from "../../core/api";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";
import {
  archiveKey,
  assignPlayer,
  fetchPlayers,
  playersKey,
  unassignPlayer,
} from "./api";
import type { Assignment } from "./player-identity";

const NONE = "none";

/** Auswahl „Profil zuordnen“, nur für Admins gerendert; zeigt den Schlüssel nur gekürzt. */
export function PlayerAssign({
  playerName,
  assignment,
}: {
  playerName: string;
  assignment: Assignment | undefined;
}) {
  const client = useQueryClient();
  const playerId = assignment?.playerId;
  const profiles = useQuery({
    queryKey: ["spielstand", "login-profile"],
    queryFn: ({ signal }) => fetchLoginProfiles(signal),
  });
  const players = useQuery({
    queryKey: playersKey,
    queryFn: ({ signal }) => fetchPlayers(signal),
  });
  const change = useMutation({
    mutationFn: (slug: string) =>
      slug === NONE
        ? unassignPlayer(playerId as number)
        : assignPlayer(playerId as number, slug),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: archiveKey }),
        client.invalidateQueries({ queryKey: playersKey }),
      ]);
    },
  });
  if (playerId === null || playerId === undefined) return null;
  const keyHint = players.data?.find((player) => player.id === playerId);
  const hint = keyHint && "keyHint" in keyHint ? keyHint.keyHint : undefined;

  return (
    <div className="grid min-w-0 gap-1">
      <Select
        value={assignment?.profile?.slug ?? NONE}
        onValueChange={(slug) => change.mutate(slug)}
        disabled={change.isPending || !profiles.data}
      >
        <SelectTrigger aria-label={`Profil zuordnen für ${playerName}`}>
          <SelectValue placeholder="Profil zuordnen" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Keine Zuordnung</SelectItem>
          {profiles.data?.map((profile) => (
            <SelectItem key={profile.slug} value={profile.slug}>
              {profile.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {hint && <span className="text-xs text-fg-dim">Schlüssel {hint} …</span>}
      {change.isError && (
        <p role="alert" className="text-sm text-danger">
          {change.error.message}
        </p>
      )}
    </div>
  );
}
