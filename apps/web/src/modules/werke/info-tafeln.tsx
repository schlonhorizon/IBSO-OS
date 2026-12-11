import {
  type CapacityResult,
  type ContributedInfoTafel,
  normalizeTafelInfo,
} from "@ibso/shared";
import { type ReactNode, useMemo } from "react";
import { useRegisterTafelContributions } from "../../core/tafel-slot";
import {
  type RecentCommissioning,
  useCapacityQuery,
  useCommissioningsQuery,
} from "./api";
import { amount } from "./capacity-view";

const SOURCE_ID = "werke";
const COMMISSIONING_WINDOW_MS = 48 * 3_600_000;
const REFRESH_MS = 60_000;
const TITLE_MAX = 60;

type CapacityProduct = CapacityResult["products"][number];

interface FreeOffer {
  werkId: number;
  werkName: string;
  productName: string;
  free: number;
}

/**
 * Freie, nicht verplante Ausgangsmenge je Werk und Produkt, abgeleitet aus der
 * Kapazitätsübersicht (Erzeugung minus Reserve minus zugesagte Lieferungen).
 * Das Werk mit der größten freien Menge gewinnt; bei Gleichstand der Name.
 */
export function largestFreeOffer(
  products: readonly CapacityProduct[],
): FreeOffer | null {
  let best: FreeOffer | null = null;
  for (const product of products) {
    for (const producer of product.producers) {
      const promised = product.deliveries
        .filter((delivery) => delivery.from.id === producer.werk.id)
        .reduce((sum, delivery) => sum + delivery.rate, 0);
      const free =
        Math.round((producer.rate - producer.reserve - promised) * 10_000) /
        10_000;
      if (free <= 0) continue;
      const better =
        best === null ||
        free > best.free ||
        (free === best.free &&
          producer.werk.name.localeCompare(best.werkName, "de") < 0);
      if (better) {
        best = {
          werkId: producer.werk.id,
          werkName: producer.werk.name,
          productName: product.productName,
          free,
        };
      }
    }
  }
  return best;
}

/** Ein Satz als Titel, wenn er passt; sonst steht er im Textfeld. */
function sentence(
  kicker: string,
  first: string,
  rest: string,
): { kicker: string; title: string; text: string } {
  return first.length <= TITLE_MAX
    ? { kicker, title: first, text: rest }
    : { kicker, title: kicker, text: `${first} ${rest}` };
}

export interface WerkeTafelData {
  capacity: CapacityResult | undefined;
  commissionings: readonly RecentCommissioning[] | undefined;
  nowMs: number;
}

/** Leitet die drei Daten-Tafeln aus den Abfragen ab (rein). Ohne Daten keine Tafel. */
export function buildWerkeTafeln({
  capacity,
  commissionings,
  nowMs,
}: WerkeTafelData): ContributedInfoTafel[] {
  const out: (ContributedInfoTafel | null)[] = [];

  if (capacity) {
    const { generatedMw, consumedMw, freeMw } = capacity.power;
    if (generatedMw > 0 || consumedMw > 0) {
      const under = freeMw < 0;
      out.push(
        normalizeTafelInfo({
          id: "werke:stromlage",
          sourceId: SOURCE_ID,
          format: "m",
          tone: under ? "alert" : "neon",
          kicker: "Stromlage",
          ...(under
            ? { title: "Unterdeckung.", text: "Bitte Licht ausschalten." }
            : {
                title: `Freie Leistung: ${amount(freeMw)} MW.`,
                text: "Verbrauchen Sie verantwortungsvoll.",
              }),
          value: `${amount(freeMw)} MW`,
          href: "/werke?ansicht=kapazitaet",
        }),
      );
    }

    const offer = largestFreeOffer(capacity.products);
    if (offer) {
      out.push(
        normalizeTafelInfo({
          id: "werke:freie-kapazitaet",
          sourceId: SOURCE_ID,
          format: "l",
          tone: "paper",
          value: amount(offer.free),
          ...sentence(
            "Freie Kapazität",
            `Werk ${offer.werkName} hat noch ${amount(offer.free)} ${offer.productName} pro Minute frei.`,
            "Jetzt buchen. Besichtigung nach Absprache.",
          ),
          href: `/werke/${offer.werkId}`,
        }),
      );
    }
  }

  for (const entry of commissionings ?? []) {
    const expiresMs = Date.parse(entry.at) + COMMISSIONING_WINDOW_MS;
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) continue;
    out.push(
      normalizeTafelInfo({
        id: `werke:inbetrieb:${entry.werkId}`,
        sourceId: SOURCE_ID,
        format: "m",
        tone: "sunny",
        kicker: "Neu in Betrieb",
        title: `Werk ${entry.werkName} ist in Betrieb.`,
        text: `Glückwunsch, ${entry.employeeName}.`,
        href: `/werke/${entry.werkId}`,
        expiresAt: new Date(expiresMs).toISOString(),
      }),
    );
  }

  return out.filter((entry) => entry !== null);
}

/** Meldet die Werke-Tafeln im Tafel-Slot an; ohne Daten (auch bei Fehlern) gibt es keine Tafel. */
export function WerkeTafelProvider({ children }: { children: ReactNode }) {
  const capacity = useCapacityQuery(false, {
    refetchInterval: REFRESH_MS,
    retry: false,
  });
  const commissionings = useCommissioningsQuery({
    refetchInterval: REFRESH_MS,
    retry: false,
  });
  const capacityData = capacity.data;
  const commissioningData = commissionings.data;
  // `dataUpdatedAt` erneuert die Liste mit jedem Abruf, damit der Ablauf der 48 Stunden greift.
  // biome-ignore lint/correctness/useExhaustiveDependencies: nur Abruf-Zeitpunkte lösen neu aus
  const entries = useMemo(
    () =>
      buildWerkeTafeln({
        capacity: capacityData,
        commissionings: commissioningData,
        nowMs: Date.now(),
      }),
    [
      capacityData,
      commissioningData,
      capacity.dataUpdatedAt,
      commissionings.dataUpdatedAt,
    ],
  );
  useRegisterTafelContributions(SOURCE_ID, entries);
  return <>{children}</>;
}
