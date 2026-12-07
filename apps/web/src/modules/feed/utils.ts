import type { FeedNormRef } from "@ibso/shared";

const dateTimeFormatter = new Intl.DateTimeFormat("de-DE", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatFeedTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return dateTimeFormatter.format(parsed);
}

export function resolveNormLink(
  number: number,
  part: number,
  norms: readonly FeedNormRef[],
): { to: string; title: string } {
  const exact = norms.find(
    (norm) => norm.number === number && norm.part === part,
  );
  if (exact) {
    return {
      to: `/norm/${exact.id}`,
      title: `${exact.ibsoId} · ${exact.title}`,
    };
  }

  if (part === 0) {
    const byNumber = norms.find((norm) => norm.number === number);
    if (byNumber) {
      return {
        to: `/norm/${byNumber.id}`,
        title: `${byNumber.ibsoId} · ${byNumber.title}`,
      };
    }
  }

  const label = part > 0 ? `IBSO ${number}-${part}` : `IBSO ${number}`;
  return {
    to: `/verzeichnis?q=${encodeURIComponent(String(number))}`,
    title: `${label} im Verzeichnis suchen`,
  };
}
