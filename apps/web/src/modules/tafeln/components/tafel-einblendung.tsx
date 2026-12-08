import { useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../../../ui";
import {
  buildTafelnByFormat,
  pickEinblendungEntry,
  type TafelEntry,
} from "../catalog";
import { markVisitModalSeen, readVisitModalSeen, useTafeln } from "../state";
import { TafelCard } from "./tafel-card";

export const EINBLENDUNG_DELAY_MS = 2_500;

function hasBlockingDialog(): boolean {
  if (typeof document === "undefined") {
    return false;
  }
  return (
    document.querySelector('[role="dialog"], [role="alertdialog"]') !== null
  );
}

export function TafelEinblendung() {
  const {
    enabled,
    isWide,
    reducedMotion,
    data,
    contributions,
    availableRoutes,
  } = useTafeln();
  const [open, setOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<TafelEntry | null>(null);
  const triggeredRef = useRef(false);

  const catalog = useMemo(
    () =>
      buildTafelnByFormat(data, {
        now: new Date(),
        availableRoutes,
        contributions,
      }),
    [data, availableRoutes, contributions],
  );
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;

  useEffect(() => {
    if (!enabled || isWide) {
      setOpen(false);
      return;
    }

    if (triggeredRef.current || readVisitModalSeen()) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const clearTimer = () => {
      if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    const removeActivityListeners = () => {
      window.removeEventListener("pointerdown", deferOnActivity, true);
      window.removeEventListener("keydown", deferOnActivity, true);
    };

    const schedule = () => {
      if (cancelled || triggeredRef.current || readVisitModalSeen()) {
        return;
      }
      clearTimer();
      timer = setTimeout(() => {
        timer = null;
        if (cancelled || triggeredRef.current || readVisitModalSeen()) {
          return;
        }
        // Laufende Dialoge (z. B. Kontomenü) nicht überlagern, sondern verschieben.
        if (hasBlockingDialog()) {
          schedule();
          return;
        }
        const chosen = pickEinblendungEntry(catalogRef.current);
        if (!chosen) {
          return;
        }
        triggeredRef.current = true;
        markVisitModalSeen();
        removeActivityListeners();
        setSelectedEntry(chosen);
        setOpen(true);
      }, EINBLENDUNG_DELAY_MS);
    };

    const deferOnActivity = () => {
      if (!triggeredRef.current && !readVisitModalSeen()) {
        schedule();
      }
    };

    schedule();
    window.addEventListener("pointerdown", deferOnActivity, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", deferOnActivity, {
      capture: true,
      passive: true,
    });

    return () => {
      cancelled = true;
      clearTimer();
      removeActivityListeners();
    };
  }, [enabled, isWide]);

  if (!open || !selectedEntry || !enabled || isWide) {
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent
        data-theme="dark"
        className="tafel-einblendung__panel tafel-world"
      >
        <DialogHeader className="tafel-einblendung__head">
          <DialogTitle className="tafel-einblendung__title">
            IBSO-Tafel
          </DialogTitle>
          <DialogDescription className="sr-only">
            Aktuelle Durchsage aus dem IBSO-Tafelnetz.
          </DialogDescription>
        </DialogHeader>

        <div className="tafel-einblendung__stage">
          <TafelCard
            entry={selectedEntry}
            showGlare={!reducedMotion}
            showBar={false}
            onInteract={() => setOpen(false)}
          />
        </div>

        <DialogFooter className="tafel-einblendung__foot">
          <DialogClose asChild>
            <Button
              variant="primary"
              className="tafel-einblendung__close-btn w-full"
            >
              Schließen
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
