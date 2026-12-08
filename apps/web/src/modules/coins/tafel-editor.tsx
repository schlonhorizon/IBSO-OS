import {
  cleanTafelText,
  type TafelCustomColor,
  type TafelCustomIcon,
  type TafelCustomPattern,
  type TafelDesign,
  type TafelFormat,
  tafelTextMaxLength,
} from "@ibso/shared";
import {
  Ban,
  Bell,
  Check,
  Crown,
  Flame,
  Megaphone,
  Rocket,
  ShieldCheck,
  Sparkles,
  Star,
  Trophy,
  Wrench,
  Zap,
} from "lucide-react";
import {
  type ComponentType,
  type FormEvent,
  useEffect,
  useId,
  useState,
} from "react";
import { TafelPreview } from "../../core/tafel-slot";
import {
  Button,
  cn,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  useOptionalToast,
} from "../../ui";
import { updateTafel, useCoinMutation } from "./api";

const dateFormat = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short",
});

export const TAFEL_COLOR_OPTIONS: ReadonlyArray<{
  value: TafelCustomColor;
  label: string;
}> = [
  { value: "orange", label: "Signalorange" },
  { value: "neon", label: "Mainframe" },
  { value: "green", label: "Werkstattgrün" },
  { value: "yellow", label: "Warngelb" },
  { value: "blue", label: "Signalblau" },
  { value: "blueprint", label: "Blaupause" },
  { value: "alert", label: "Alarmrot" },
  { value: "dusk", label: "Nachtschicht" },
  { value: "paper", label: "Aktenpapier" },
  { value: "pink", label: "FixBrauerei" },
];

export const TAFEL_PATTERN_OPTIONS: ReadonlyArray<{
  value: TafelCustomPattern;
  label: string;
}> = [
  { value: "solid", label: "Glatt" },
  { value: "stripes", label: "Streifen" },
  { value: "grid", label: "Raster" },
  { value: "dots", label: "Punkte" },
  { value: "scanlines", label: "Scanlinien" },
  { value: "truss", label: "Fachwerk" },
];

export const TAFEL_ICON_OPTIONS: ReadonlyArray<{
  value: TafelCustomIcon;
  label: string;
  Icon: ComponentType<{ className?: string; strokeWidth?: number }>;
}> = [
  { value: "megaphone", label: "Durchsage", Icon: Megaphone },
  { value: "star", label: "Stern", Icon: Star },
  { value: "trophy", label: "Pokal", Icon: Trophy },
  { value: "zap", label: "Energie", Icon: Zap },
  { value: "wrench", label: "Werkzeug", Icon: Wrench },
  { value: "flame", label: "Alarm", Icon: Flame },
  { value: "rocket", label: "Rakete", Icon: Rocket },
  { value: "crown", label: "Krone", Icon: Crown },
  { value: "bell", label: "Signal", Icon: Bell },
  { value: "sparkles", label: "Glanz", Icon: Sparkles },
  { value: "shield", label: "Norm", Icon: ShieldCheck },
  { value: "none", label: "Ohne", Icon: Ban },
];

export function tafelFormatLabel(format: TafelFormat): string {
  switch (format) {
    case "s":
      return "Format S";
    case "m":
      return "Format M";
    case "l":
      return "Format L";
  }
}

export interface TafelEditorDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entryId: number;
  format: TafelFormat;
  buyerName: string;
  initialText: string;
  initialDesign: TafelDesign;
  expiresAt?: string | null;
}

export function TafelEditorDialog({
  open,
  onOpenChange,
  entryId,
  format,
  buyerName,
  initialText,
  initialDesign,
  expiresAt,
}: TafelEditorDialogProps) {
  const fieldId = useId();
  const toast = useOptionalToast();
  const [text, setText] = useState(initialText);
  const [design, setDesign] = useState<TafelDesign>(initialDesign);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setText(initialText);
      setDesign(initialDesign);
      setValidationError(null);
    }
  }, [open, initialText, initialDesign]);

  const cleaned = cleanTafelText(text);
  const isTooLong = cleaned.length > tafelTextMaxLength;
  const isEmpty = cleaned.length === 0;

  const save = useCoinMutation(
    () => updateTafel(entryId, cleaned, design),
    () => {
      toast?.toast({
        title: "Tafel aktualisiert",
        description: "Deine Gestaltung erscheint sofort auf den Masten.",
        variant: "success",
      });
      onOpenChange(false);
    },
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isEmpty) {
      setValidationError("Bitte gib einen Text für deine Tafel ein.");
      return;
    }
    if (isTooLong) {
      setValidationError(
        `Der Tafeltext darf höchstens ${tafelTextMaxLength} Zeichen lang sein.`,
      );
      return;
    }
    setValidationError(null);
    save.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" className="coin-tafel-dialog">
        <DialogHeader>
          <DialogTitle>Eigene Tafel gestalten</DialogTitle>
          <DialogDescription>
            {tafelFormatLabel(format)} · Bearbeitbar während der 24 Stunden
            {expiresAt
              ? ` (aktiv bis ${dateFormat.format(new Date(expiresAt))})`
              : ""}
            .
          </DialogDescription>
        </DialogHeader>

        <form className="space-y-5" onSubmit={handleSubmit}>
          <section aria-label="Live-Vorschau der Tafel" className="space-y-2">
            <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
              Live-Vorschau · {tafelFormatLabel(format)}
            </p>
            <TafelPreview
              format={format}
              text={text}
              buyerName={buyerName}
              design={design}
            />
          </section>

          <Field
            label="Text für die Tafel"
            htmlFor={`${fieldId}-text`}
            required
            hint={`${cleaned.length} / ${tafelTextMaxLength} Zeichen`}
            error={validationError ?? undefined}
          >
            <Input
              id={`${fieldId}-text`}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                if (validationError) setValidationError(null);
              }}
              maxLength={tafelTextMaxLength}
              placeholder="Deine Durchsage (höchstens 60 Zeichen) …"
            />
          </Field>

          <fieldset className="space-y-2">
            <legend className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
              Hintergrundfarbe
            </legend>
            <div className="tafel-world coin-tafel-swatches">
              {TAFEL_COLOR_OPTIONS.map((option) => {
                const selected = design.color === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    data-tafel-color-option={option.value}
                    onClick={() =>
                      setDesign((prev) => ({ ...prev, color: option.value }))
                    }
                    className={cn(
                      "coin-tafel-swatch",
                      `tafel-swatch--${option.value}`,
                      selected && "coin-tafel-swatch--active",
                    )}
                  >
                    <span className="truncate">{option.label}</span>
                    {selected && (
                      <Check
                        className="h-3.5 w-3.5 shrink-0"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
              Hintergrundmuster
            </legend>
            <div className="coin-tafel-choices">
              {TAFEL_PATTERN_OPTIONS.map((option) => {
                const selected = design.pattern === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={selected}
                    data-tafel-pattern-option={option.value}
                    onClick={() =>
                      setDesign((prev) => ({ ...prev, pattern: option.value }))
                    }
                    className={cn(
                      "coin-tafel-choice",
                      selected && "coin-tafel-choice--active",
                    )}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <fieldset className="space-y-2">
            <legend className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
              Symbol
            </legend>
            <div className="coin-tafel-choices">
              {TAFEL_ICON_OPTIONS.map(({ value, label, Icon }) => {
                const selected = design.icon === value;
                return (
                  <button
                    key={value}
                    type="button"
                    aria-pressed={selected}
                    data-tafel-icon-option={value}
                    onClick={() =>
                      setDesign((prev) => ({ ...prev, icon: value }))
                    }
                    className={cn(
                      "coin-tafel-choice",
                      selected && "coin-tafel-choice--active",
                    )}
                  >
                    <Icon
                      className="h-4 w-4 shrink-0"
                      strokeWidth={2.25}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {save.error && (
            <p className="text-sm font-medium text-danger" role="alert">
              {save.error.message}
            </p>
          )}

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Abbrechen
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant="primary"
              disabled={save.isPending || isEmpty || isTooLong}
            >
              {save.isPending ? "Wird gespeichert …" : "Gestaltung speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
