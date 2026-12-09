import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { ErrorState, LoadingState } from "../../ui";
import { type ArchivedSave, archiveKey, fetchSave } from "./api";

/** Lädt den ausgewählten Spielstand (geteilt über alle Tabs) mit Lade- und Fehlerzustand. */
export function WithSave({
  id,
  children,
}: {
  id: string;
  children: (save: ArchivedSave) => ReactNode;
}) {
  const detail = useQuery({
    queryKey: [...archiveKey, id],
    queryFn: ({ signal }) => fetchSave(id, signal),
  });
  if (detail.isPending)
    return <LoadingState label="Spielstand wird geladen …" />;
  if (detail.isError)
    return (
      <ErrorState
        message={detail.error.message}
        onRetry={() => void detail.refetch()}
      />
    );
  return <>{children(detail.data)}</>;
}
