import { X } from "lucide-react";
import { Dialog as RadixDialog } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildTafelnByFormat,
  pickEinblendungEntry,
  type TafelEntry,
} from "../catalog";
import { markVisitModalSeen, readVisitModalSeen, useTafeln } from "../state";
import { TafelCard } from "./tafel-card";

export const EINBLENDUNG_DELAY_MS = 2_500;

export function TafelEinblendung() {
  const { enabled, isWide, reducedMotion, data } = useTafeln();
  const [open, setOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<TafelEntry | null>(null);
  const triggeredRef = useRef(false);

  const catalog = useMemo(() => buildTafelnByFormat(data), [data]);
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
    <RadixDialog.Root open={open} onOpenChange={setOpen}>
      <RadixDialog.Portal>
        <RadixDialog.Overlay className="tafel-einblendung__backdrop tafel-world" />
        <div className="tafel-einblendung__wrap tafel-world">
          <RadixDialog.Content className="tafel-einblendung__panel">
            <div className="tafel-einblendung__head">
              <RadixDialog.Title className="tafel-einblendung__title">
                IBSO-Tafel
              </RadixDialog.Title>
              <RadixDialog.Description className="sr-only">
                Aktuelle Durchsage aus dem IBSO-Tafelnetz.
              </RadixDialog.Description>
              <RadixDialog.Close
                type="button"
                aria-label="Tafel schließen"
                className="tafel-einblendung__close-icon"
              >
                <X className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
              </RadixDialog.Close>
            </div>

            <div className="tafel-einblendung__stage">
              <TafelCard
                entry={selectedEntry}
                showGlare={!reducedMotion}
                showBar={false}
                onInteract={() => setOpen(false)}
              />
            </div>

            <div className="tafel-einblendung__foot">
              <RadixDialog.Close
                type="button"
                className="tafel-einblendung__close-btn"
              >
                Schließen
              </RadixDialog.Close>
            </div>
          </RadixDialog.Content>
        </div>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
