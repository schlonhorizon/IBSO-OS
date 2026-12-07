import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  buildTafelnByFormat,
  hasTafelEntryData,
  ROTATION_PERIOD_MS,
  SLOT_FORMAT,
  SLOT_GLARE_CLASS,
  SLOT_INITIAL_BAR_CLASS,
  SLOT_KEYS,
  SLOT_OFFSETS_MS,
  SLOT_PARTNER,
  STATIC_FALLBACK_BY_FORMAT,
  selectTafelForSlot,
  type TafelEntry,
  type TafelId,
  type TafelSlotKey,
} from "../catalog";
import { useTafeln } from "../state";
import { TafelCard } from "./tafel-card";

const TICK_INTERVAL_MS = 500;
const FLICKER_CLEANUP_MS = 650;

interface SlotRuntime {
  step: number;
  cycle: number;
  due: number;
  currentId: TafelId | null;
  flickerKey: number;
}

type SlotsState = Record<TafelSlotKey, SlotRuntime>;

function createInitialSlots(
  now: number,
  catalog: ReturnType<typeof buildTafelnByFormat>,
): SlotsState {
  const state = {} as SlotsState;
  for (const key of SLOT_KEYS) {
    const isLeft = key.startsWith("left-");
    const step = isLeft ? 0 : 1;
    const format = SLOT_FORMAT[key];
    const partner = SLOT_PARTNER[key];
    const partnerId = state[partner]?.currentId ?? null;
    const chosen = selectTafelForSlot(catalog[format], step, partnerId);

    state[key] = {
      step,
      cycle: 0,
      due: now + ROTATION_PERIOD_MS + SLOT_OFFSETS_MS[key],
      currentId: chosen?.id ?? null,
      flickerKey: 0,
    };
  }
  return state;
}

function rescheduleSlots(prev: SlotsState, now: number): SlotsState {
  const next = {} as SlotsState;
  for (const key of SLOT_KEYS) {
    next[key] = {
      ...prev[key],
      cycle: 0,
      due: now + ROTATION_PERIOD_MS + SLOT_OFFSETS_MS[key],
      flickerKey: 0,
    };
  }
  return next;
}

function findEntryForSlot(
  catalog: ReturnType<typeof buildTafelnByFormat>,
  key: TafelSlotKey,
  slot: SlotRuntime,
  partnerId: TafelId | null,
): TafelEntry {
  const format = SLOT_FORMAT[key];
  const list = catalog[format].filter(hasTafelEntryData);
  if (slot.currentId !== null) {
    const match = list.find((entry) => entry.id === slot.currentId);
    if (match) {
      return match;
    }
  }
  return (
    selectTafelForSlot(list, slot.step, partnerId) ??
    STATIC_FALLBACK_BY_FORMAT[format]
  );
}

export function TafelMasten() {
  const { enabled, isWide, reducedMotion, data, availableRoutes } = useTafeln();
  const [seriesSeed, setSeriesSeed] = useState(0);

  const catalog = useMemo(
    () =>
      buildTafelnByFormat(data, {
        availableRoutes,
        pickSeriesIndex: (length) => (length > 0 ? seriesSeed % length : 0),
      }),
    [data, availableRoutes, seriesSeed],
  );

  const [slots, setSlots] = useState<SlotsState>(() =>
    createInitialSlots(Date.now(), catalog),
  );

  const flickerTimersRef = useRef<
    Partial<Record<TafelSlotKey, ReturnType<typeof setTimeout>>>
  >({});

  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const wasEnabledRef = useRef(enabled);
  const wasActiveRef = useRef(enabled && isWide && !reducedMotion);

  const clearFlickerTimers = useCallback(() => {
    for (const timer of Object.values(flickerTimersRef.current)) {
      if (timer !== undefined) {
        clearTimeout(timer);
      }
    }
    flickerTimersRef.current = {};
  }, []);

  useEffect(() => {
    return () => {
      clearFlickerTimers();
    };
  }, [clearFlickerTimers]);

  useEffect(() => {
    if (!enabled) {
      clearFlickerTimers();
      wasEnabledRef.current = false;
      wasActiveRef.current = false;
      return;
    }

    const isActive = enabled && isWide && !reducedMotion;
    if (!wasEnabledRef.current || (isActive && !wasActiveRef.current)) {
      clearFlickerTimers();
      setSlots((prev) => rescheduleSlots(prev, Date.now()));
    }
    wasEnabledRef.current = true;
    wasActiveRef.current = isActive;

    const timer = setInterval(() => {
      const now = Date.now();
      const hidden =
        typeof document !== "undefined" ? Boolean(document.hidden) : false;
      const canRotate = enabled && isWide && !reducedMotion && !hidden;

      setSlots((prev) => {
        if (!canRotate) {
          const anyDue = SLOT_KEYS.some((key) => now >= prev[key].due);
          return anyDue ? rescheduleSlots(prev, now) : prev;
        }

        let changed = false;
        const next: SlotsState = { ...prev };
        let advancedSeries = false;

        for (const key of SLOT_KEYS) {
          const slot = next[key];
          if (now < slot.due) {
            continue;
          }
          changed = true;

          const format = SLOT_FORMAT[key];
          const partnerKey = SLOT_PARTNER[key];
          const partnerId = next[partnerKey].currentId;
          const nextStep = slot.step + 1;
          const nextEntry = selectTafelForSlot(
            catalogRef.current[format],
            nextStep,
            partnerId,
            slot.currentId,
          );
          const nextId = nextEntry?.id ?? null;
          const didChangeEntry = nextId !== null && nextId !== slot.currentId;

          if (format === "m") {
            advancedSeries = true;
          }

          next[key] = {
            step: nextStep,
            cycle: slot.cycle + 1,
            due: now + ROTATION_PERIOD_MS,
            currentId: nextId,
            flickerKey: didChangeEntry ? slot.flickerKey + 1 : slot.flickerKey,
          };

          if (didChangeEntry) {
            const existing = flickerTimersRef.current[key];
            if (existing !== undefined) {
              clearTimeout(existing);
            }
            flickerTimersRef.current[key] = setTimeout(() => {
              delete flickerTimersRef.current[key];
              setSlots((current) => {
                if (current[key].flickerKey === 0) {
                  return current;
                }
                return {
                  ...current,
                  [key]: { ...current[key], flickerKey: 0 },
                };
              });
            }, FLICKER_CLEANUP_MS);
          }
        }

        if (advancedSeries) {
          setSeriesSeed((s) => s + 1);
        }

        return changed ? next : prev;
      });
    }, TICK_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [enabled, isWide, reducedMotion, clearFlickerTimers]);

  if (!enabled) {
    return null;
  }

  function renderMast(side: "left" | "right") {
    const sideKeys: readonly TafelSlotKey[] =
      side === "left"
        ? ["left-s", "left-l", "left-m"]
        : ["right-s", "right-l", "right-m"];

    return (
      <aside
        className={`tafel-mast tafel-mast--${side} tafel-world`}
        aria-label={side === "left" ? "Tafeln links" : "Tafeln rechts"}
      >
        <div className="tafel-mast__cap" aria-hidden="true" />
        <div className="tafel-mast__frame">
          {sideKeys.map((key) => {
            const format = SLOT_FORMAT[key];
            const runtime = slots[key];
            const partnerId = slots[SLOT_PARTNER[key]].currentId;
            const entry = findEntryForSlot(catalog, key, runtime, partnerId);
            const barClass =
              runtime.cycle === 0
                ? SLOT_INITIAL_BAR_CLASS[key]
                : "tafel__bar--12s";

            return (
              <div
                key={key}
                className={`tafel-mast__slot tafel-mast__slot--${format}`}
                data-tafel-slot={key}
              >
                {entry && (
                  <TafelCard
                    entry={entry}
                    glareClass={SLOT_GLARE_CLASS[key]}
                    barClass={barClass}
                    barKey={runtime.cycle}
                    flickerKey={runtime.flickerKey}
                    onFlickerEnd={() => {
                      setSlots((current) =>
                        current[key].flickerKey === 0
                          ? current
                          : {
                              ...current,
                              [key]: { ...current[key], flickerKey: 0 },
                            },
                      );
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </aside>
    );
  }

  return (
    <>
      {renderMast("left")}
      {renderMast("right")}
    </>
  );
}
