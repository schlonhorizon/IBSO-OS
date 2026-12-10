import { useQuery } from "@tanstack/react-query";
import { fetchWerkOverview, werkOverviewKey } from "./api";

/** Werke mit ihrer angehängten Planung. Wird nur bei Bedarf geladen. */
export function useWerkOverview(enabled = true) {
  return useQuery({
    queryKey: werkOverviewKey,
    queryFn: ({ signal }) => fetchWerkOverview(signal),
    enabled,
  });
}
