import {
  PRODUCT_UNIT_LABELS,
  type ProductUnit,
  type WerkIncomingDelivery,
  type WerkInputPosition,
  type WerkOutputPosition,
  type WerkRecipe,
} from "@ibso/shared";
import { type FormEvent, useId, useState } from "react";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
  useToast,
} from "../../ui";
import {
  useSaveDeliveryMutation,
  useSavePositionMutation,
  useSavePowerMutation,
  useWerkeQuery,
} from "./api";
import { PRODUCT_OPTIONS } from "./products";

/** Dezimalzahl aus einem Textfeld; Komma und Punkt sind erlaubt. */
function parseNumber(value: string) {
  const normalized = value.trim().replace(",", ".");
  if (normalized === "") return Number.NaN;
  return Number(normalized);
}

const unitOf = (product: string): ProductUnit | null =>
  PRODUCT_OPTIONS.find((option) => option.id === product)?.unit ?? null;

function ProductSelect({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const solids = PRODUCT_OPTIONS.filter((option) => option.unit === "items");
  const fluids = PRODUCT_OPTIONS.filter((option) => option.unit === "m3");
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger id={id}>
        <SelectValue placeholder="Produkt wählen" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          <SelectLabel>Stückgut</SelectLabel>
          {solids.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </SelectGroup>
        <SelectGroup>
          <SelectLabel>Flüssigkeiten und Gase</SelectLabel>
          {fluids.map((option) => (
            <SelectItem key={option.id} value={option.id}>
              {option.name}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="font-mono text-sm font-medium text-danger">
      {message}
    </p>
  );
}

function DialogShell({
  open,
  onOpenChange,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" mobileFullscreen>
        {open && children}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Rezept-Position (Rohstoff-Eingang oder Ausgang)

export interface PositionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  werkId: number;
  kind: "input" | "output";
  position?: WerkInputPosition | WerkOutputPosition;
}

export function PositionDialog({
  open,
  onOpenChange,
  ...rest
}: PositionDialogProps) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange}>
      <PositionForm onClose={() => onOpenChange(false)} {...rest} />
    </DialogShell>
  );
}

function PositionForm({
  werkId,
  kind,
  position,
  onClose,
}: Omit<PositionDialogProps, "open" | "onOpenChange"> & {
  onClose: () => void;
}) {
  const { toast } = useToast();
  const save = useSavePositionMutation(werkId);
  const ids = useId();
  const output = position && "byproduct" in position ? position : undefined;
  const [product, setProduct] = useState(position?.product ?? "");
  const [rate, setRate] = useState(position ? String(position.rate) : "");
  const [byproduct, setByproduct] = useState(output?.byproduct ?? false);
  const [reserve, setReserve] = useState(output ? String(output.reserve) : "0");
  const [error, setError] = useState<string | null>(null);
  const unit = unitOf(product);
  const isOutput = kind === "output";
  const noun = isOutput ? "Ausgang" : "Rohstoff-Eingang";

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!product) return setError("Bitte ein Produkt wählen.");
    const amount = parseNumber(rate);
    if (!(amount > 0)) {
      return setError("Bitte eine Menge pro Minute größer als 0 angeben.");
    }
    const reserveAmount = isOutput ? parseNumber(reserve) : 0;
    if (Number.isNaN(reserveAmount) || reserveAmount < 0) {
      return setError("Die Reserve muss 0 oder größer sein.");
    }
    save.mutate(
      {
        positionId: position?.id,
        input:
          position === undefined
            ? {
                kind,
                product,
                rate: amount,
                byproduct: isOutput && byproduct,
                reserve: reserveAmount,
              }
            : {
                product,
                rate: amount,
                byproduct: isOutput && byproduct,
                reserve: reserveAmount,
              },
      },
      {
        onSuccess: () => {
          toast({
            title: position ? `${noun} aktualisiert` : `${noun} eingetragen`,
          });
          onClose();
        },
        onError: (failure) => setError(failure.message),
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>
          {position ? `${noun} ändern` : `${noun} hinzufügen`}
        </DialogTitle>
        <DialogDescription>
          {isOutput
            ? "Produkt, das das Werk erzeugt, auch Nebenprodukte. Die Reserve ist der Eigenbedarf, der nicht verplant werden soll."
            : "Rohstoff, den das Werk selbst fördert oder anliefert. Lieferungen aus anderen Werken stehen unter „Lieferungen“."}
        </DialogDescription>
      </DialogHeader>
      <Field label="Produkt" htmlFor={`${ids}-product`} required>
        <ProductSelect
          id={`${ids}-product`}
          value={product}
          onChange={setProduct}
        />
      </Field>
      <Field
        label={`Menge pro Minute${unit ? ` (${PRODUCT_UNIT_LABELS[unit]})` : ""}`}
        htmlFor={`${ids}-rate`}
        required
      >
        <Input
          id={`${ids}-rate`}
          inputMode="decimal"
          autoComplete="off"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
        />
      </Field>
      {isOutput && (
        <>
          <Field
            label="Reserve pro Minute (Eigenbedarf)"
            htmlFor={`${ids}-reserve`}
            hint="Standard 0. Lieferungen, die in die Reserve greifen, werden mit einer Warnung gespeichert."
          >
            <Input
              id={`${ids}-reserve`}
              inputMode="decimal"
              autoComplete="off"
              value={reserve}
              onChange={(event) => setReserve(event.target.value)}
            />
          </Field>
          <label
            htmlFor={`${ids}-byproduct`}
            className="flex min-h-11 items-center gap-3 text-sm"
          >
            <input
              id={`${ids}-byproduct`}
              type="checkbox"
              className="size-5 accent-accent"
              checked={byproduct}
              onChange={(event) => setByproduct(event.target.checked)}
            />
            <span>Nebenprodukt</span>
          </label>
        </>
      )}
      <FormError message={error} />
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Abbrechen
        </Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {save.isPending ? "Wird gespeichert …" : "Speichern"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Strom

export function PowerDialog({
  open,
  onOpenChange,
  werkId,
  power,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  werkId: number;
  power: WerkRecipe["power"];
}) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange}>
      <PowerForm
        werkId={werkId}
        power={power}
        onClose={() => onOpenChange(false)}
      />
    </DialogShell>
  );
}

function PowerForm({
  werkId,
  power,
  onClose,
}: {
  werkId: number;
  power: WerkRecipe["power"];
  onClose: () => void;
}) {
  const { toast } = useToast();
  const save = useSavePowerMutation(werkId);
  const ids = useId();
  const [consumption, setConsumption] = useState(String(power.consumptionMw));
  const [generation, setGeneration] = useState(String(power.generationMw));
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const consumptionMw = parseNumber(consumption);
    const generationMw = parseNumber(generation);
    if (
      Number.isNaN(consumptionMw) ||
      Number.isNaN(generationMw) ||
      consumptionMw < 0 ||
      generationMw < 0
    ) {
      return setError("Strom in MW muss 0 oder größer sein.");
    }
    save.mutate(
      { consumptionMw, generationMw },
      {
        onSuccess: () => {
          toast({ title: "Strom aktualisiert" });
          onClose();
        },
        onError: (failure) => setError(failure.message),
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Strom ändern</DialogTitle>
        <DialogDescription>
          Kraftwerke tragen eine Erzeugung ein, ihren Brennstoff als normalen
          Eingang.
        </DialogDescription>
      </DialogHeader>
      <Field label="Verbrauch (MW)" htmlFor={`${ids}-consumption`}>
        <Input
          id={`${ids}-consumption`}
          inputMode="decimal"
          autoComplete="off"
          value={consumption}
          onChange={(event) => setConsumption(event.target.value)}
        />
      </Field>
      <Field label="Erzeugung (MW)" htmlFor={`${ids}-generation`}>
        <Input
          id={`${ids}-generation`}
          inputMode="decimal"
          autoComplete="off"
          value={generation}
          onChange={(event) => setGeneration(event.target.value)}
        />
      </Field>
      <FormError message={error} />
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Abbrechen
        </Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {save.isPending ? "Wird gespeichert …" : "Speichern"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Lieferung (wird beim Empfänger angelegt)

export function DeliveryDialog({
  open,
  onOpenChange,
  werkId,
  delivery,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  werkId: number;
  delivery?: WerkIncomingDelivery;
}) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange}>
      <DeliveryForm
        werkId={werkId}
        delivery={delivery}
        onClose={() => onOpenChange(false)}
      />
    </DialogShell>
  );
}

function DeliveryForm({
  werkId,
  delivery,
  onClose,
}: {
  werkId: number;
  delivery?: WerkIncomingDelivery;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const save = useSaveDeliveryMutation(werkId);
  const suppliers = useWerkeQuery({});
  const ids = useId();
  const [fromWerkId, setFromWerkId] = useState(
    delivery ? String(delivery.from.id) : "",
  );
  const [product, setProduct] = useState(delivery?.product ?? "");
  const [rate, setRate] = useState(delivery ? String(delivery.rate) : "");
  const [error, setError] = useState<string | null>(null);
  const unit = unitOf(product);
  // Selbstbelieferung ist verboten: das Empfängerwerk steht nicht zur Wahl.
  const choices = (suppliers.data ?? []).filter((werk) => werk.id !== werkId);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!fromWerkId) return setError("Bitte das liefernde Werk wählen.");
    if (!product) return setError("Bitte ein Produkt wählen.");
    const amount = parseNumber(rate);
    if (!(amount > 0)) {
      return setError("Bitte eine Menge pro Minute größer als 0 angeben.");
    }
    save.mutate(
      {
        deliveryId: delivery?.id,
        input: { fromWerkId: Number(fromWerkId), product, rate: amount },
      },
      {
        onSuccess: ({ warning }) => {
          toast({
            title: delivery ? "Lieferung aktualisiert" : "Lieferung angelegt",
          });
          if (warning) {
            toast({
              title:
                warning.status === "ueberbucht"
                  ? "Warnung: Überbucht"
                  : "Warnung: Reserve",
              description: warning.message,
              variant: "danger",
              duration: 9000,
            });
          }
          onClose();
        },
        onError: (failure) => setError(failure.message),
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>
          {delivery ? "Lieferung ändern" : "Lieferung anlegen"}
        </DialogTitle>
        <DialogDescription>
          Ein anderes Werk liefert dieses Produkt an dieses Werk. Überbuchung
          und Eingriffe in die Reserve werden gespeichert, aber gemeldet.
        </DialogDescription>
      </DialogHeader>
      <Field label="Lieferndes Werk" htmlFor={`${ids}-from`} required>
        <Select value={fromWerkId} onValueChange={setFromWerkId}>
          <SelectTrigger id={`${ids}-from`}>
            <SelectValue placeholder="Werk wählen" />
          </SelectTrigger>
          <SelectContent>
            {choices.map((werk) => (
              <SelectItem key={werk.id} value={String(werk.id)}>
                {werk.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Produkt" htmlFor={`${ids}-product`} required>
        <ProductSelect
          id={`${ids}-product`}
          value={product}
          onChange={setProduct}
        />
      </Field>
      <Field
        label={`Menge pro Minute${unit ? ` (${PRODUCT_UNIT_LABELS[unit]})` : ""}`}
        htmlFor={`${ids}-rate`}
        required
      >
        <Input
          id={`${ids}-rate`}
          inputMode="decimal"
          autoComplete="off"
          value={rate}
          onChange={(event) => setRate(event.target.value)}
        />
      </Field>
      <FormError message={error} />
      <DialogFooter>
        <Button variant="ghost" onClick={onClose}>
          Abbrechen
        </Button>
        <Button type="submit" variant="primary" disabled={save.isPending}>
          {save.isPending ? "Wird gespeichert …" : "Speichern"}
        </Button>
      </DialogFooter>
    </form>
  );
}
