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

export function TafelEinblendung() {
  const { enabled, isWide, reducedMotion, data, availableRoutes } = useTafeln();
  const [open, setOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<TafelEntry | null>(null);
  const triggeredRef = useRef(false);

  const catalog = useMemo(
    () => buildTafelnByFormat(data, { availableRoutes }),
    [data, availableRoutes],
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

    const timer = setTimeout(() => {
      if (triggeredRef.current || readVisitModalSeen()) {
        return;
      }
      const chosen = pickEinblendungEntry(catalogRef.current);
      if (!chosen) {
        return;
      }
      triggeredRef.current = true;
      markVisitModalSeen();
      setSelectedEntry(chosen);
      setOpen(true);
    }, EINBLENDUNG_DELAY_MS);

    return () => clearTimeout(timer);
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
