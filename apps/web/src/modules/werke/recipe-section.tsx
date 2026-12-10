import {
  CAPACITY_STATUS_LABELS,
  type CapacityStatus,
  PRODUCT_UNIT_LABELS,
  type ProductUnit,
  SUPPLY_GAP_LABELS,
  type WerkIncomingDelivery,
  type WerkInputPosition,
  type WerkOutputPosition,
  type WerkRecipe,
} from "@ibso/shared";
import { Pencil, Plus, Trash2, Zap } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router";
import {
  Badge,
  type BadgeVariant,
  Button,
  ErrorState,
  LoadingState,
  MeterBar,
  Panel,
  PanelHeader,
  PanelTitle,
  useToast,
} from "../../ui";
import {
  useDeleteDeliveryMutation,
  useDeletePositionMutation,
  useRecipeQuery,
} from "./api";
import {
  DeliveryDialog,
  PositionDialog,
  type PositionDialogProps,
  PowerDialog,
} from "./recipe-dialogs";

const number = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 4 });

function amount(value: number, unit: ProductUnit) {
  return `${number.format(value)} ${PRODUCT_UNIT_LABELS[unit]}`;
}

const statusVariants: Record<CapacityStatus, BadgeVariant> = {
  ok: "valid",
  reserve: "accent",
  ueberbucht: "withdrawn",
};

function CapacityBadge({ status }: { status: CapacityStatus }) {
  return (
    <Badge variant={statusVariants[status]}>
      {CAPACITY_STATUS_LABELS[status]}
    </Badge>
  );
}

function SubHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
      {children}
    </h3>
  );
}

function Row({ children }: { children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b-[length:var(--border-thin)] border-line-soft py-2.5 last:border-b-0">
      {children}
    </li>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="font-mono text-sm text-fg-faint">{children}</p>;
}

function RowActions({
  label,
  onEdit,
  onDelete,
  busy,
}: {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
  busy: boolean;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${label} ändern`}
        onClick={onEdit}
      >
        <Pencil className="size-4" strokeWidth={2.25} aria-hidden="true" />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`${label} entfernen`}
        disabled={busy}
        onClick={onDelete}
      >
        <Trash2 className="size-4" strokeWidth={2.25} aria-hidden="true" />
      </Button>
    </div>
  );
}

type PositionTarget = Pick<PositionDialogProps, "kind" | "position">;

export function RecipePanels({ werkId }: { werkId: number }) {
  const recipe = useRecipeQuery(werkId);
  if (recipe.isPending) return <LoadingState label="Rezept wird geladen …" />;
  if (recipe.isError || !recipe.data) {
    return (
      <ErrorState
        message={
          recipe.error?.message ?? "Das Rezept konnte nicht geladen werden."
        }
        onRetry={() => recipe.refetch()}
      />
    );
  }
  return <RecipeContent werkId={werkId} recipe={recipe.data} />;
}

function RecipeContent({
  werkId,
  recipe,
}: {
  werkId: number;
  recipe: WerkRecipe;
}) {
  const { toast } = useToast();
  const removePosition = useDeletePositionMutation(werkId);
  const removeDelivery = useDeleteDeliveryMutation(werkId);
  const [positionTarget, setPositionTarget] = useState<PositionTarget | null>(
    null,
  );
  const [powerOpen, setPowerOpen] = useState(false);
  const [deliveryTarget, setDeliveryTarget] = useState<{
    delivery?: WerkIncomingDelivery;
  } | null>(null);

  const failed = (title: string) => (error: Error) =>
    toast({ title, description: error.message, variant: "danger" });

  function deletePosition(position: WerkInputPosition | WerkOutputPosition) {
    removePosition.mutate(position.id, {
      onSuccess: () =>
        toast({
          title: "Position entfernt",
          description: position.productName,
        }),
      onError: failed("Entfernen fehlgeschlagen"),
    });
  }

  function deleteDelivery(delivery: WerkIncomingDelivery) {
    removeDelivery.mutate(delivery.id, {
      onSuccess: () =>
        toast({
          title: "Lieferung entfernt",
          description: `${delivery.productName} von ${delivery.from.name}`,
        }),
      onError: failed("Entfernen fehlgeschlagen"),
    });
  }

  return (
    <>
      <div className="grid gap-6 md:grid-cols-2">
        <Panel aria-label="Rezept" className="space-y-6">
          <PanelHeader className="mb-0">
            <PanelTitle>Rezept</PanelTitle>
          </PanelHeader>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SubHeading>Eingänge</SubHeading>
              <Button
                size="sm"
                onClick={() => setPositionTarget({ kind: "input" })}
              >
                <Plus
                  className="size-4"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Rohstoff hinzufügen
              </Button>
            </div>
            {recipe.inputs.length === 0 ? (
              <Empty>Keine Rohstoff-Eingänge eingetragen.</Empty>
            ) : (
              <ul>
                {recipe.inputs.map((position) => (
                  <Row key={position.id}>
                    <span className="min-w-0 wrap-anywhere">
                      <strong>{position.productName}</strong>
                      <span className="ml-2 font-mono text-sm text-fg-dim">
                        {amount(position.rate, position.unit)}
                      </span>
                    </span>
                    <RowActions
                      label={position.productName}
                      busy={removePosition.isPending}
                      onEdit={() =>
                        setPositionTarget({ kind: "input", position })
                      }
                      onDelete={() => deletePosition(position)}
                    />
                  </Row>
                ))}
              </ul>
            )}
            <p className="text-xs text-fg-faint">
              Lieferungen aus anderen Werken stehen unter „Lieferungen“.
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SubHeading>Ausgänge</SubHeading>
              <Button
                size="sm"
                onClick={() => setPositionTarget({ kind: "output" })}
              >
                <Plus
                  className="size-4"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Ausgang hinzufügen
              </Button>
            </div>
            {recipe.outputs.length === 0 ? (
              <Empty>Keine Ausgänge eingetragen.</Empty>
            ) : (
              <ul>
                {recipe.outputs.map((position) => (
                  <Row key={position.id}>
                    <span className="min-w-0 wrap-anywhere">
                      <strong>{position.productName}</strong>
                      <span className="ml-2 font-mono text-sm text-fg-dim">
                        {amount(position.rate, position.unit)}
                      </span>
                      {position.byproduct && (
                        <Badge variant="neutral" className="ml-2">
                          Nebenprodukt
                        </Badge>
                      )}
                      {position.reserve > 0 && (
                        <span className="ml-2 font-mono text-xs text-fg-dim">
                          Reserve {amount(position.reserve, position.unit)}
                        </span>
                      )}
                    </span>
                    <RowActions
                      label={position.productName}
                      busy={removePosition.isPending}
                      onEdit={() =>
                        setPositionTarget({ kind: "output", position })
                      }
                      onDelete={() => deletePosition(position)}
                    />
                  </Row>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <SubHeading>Strom</SubHeading>
              <Button size="sm" onClick={() => setPowerOpen(true)}>
                <Zap className="size-4" strokeWidth={2.25} aria-hidden="true" />
                Strom ändern
              </Button>
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-fg-dim">
                Verbrauch
              </dt>
              <dd className="font-mono">
                {number.format(recipe.power.consumptionMw)} MW
              </dd>
              <dt className="font-mono text-xs uppercase tracking-[0.1em] text-fg-dim">
                Erzeugung
              </dt>
              <dd className="font-mono">
                {number.format(recipe.power.generationMw)} MW
              </dd>
            </dl>
          </div>
        </Panel>

        <div className="space-y-6">
          <Panel aria-label="Lieferungen">
            <PanelHeader>
              <PanelTitle>Lieferungen</PanelTitle>
              <Button size="sm" onClick={() => setDeliveryTarget({})}>
                <Plus
                  className="size-4"
                  strokeWidth={2.25}
                  aria-hidden="true"
                />
                Lieferung anlegen
              </Button>
            </PanelHeader>
            {recipe.deliveries.length === 0 ? (
              <Empty>
                Dieses Werk bezieht keine Lieferungen aus anderen Werken.
              </Empty>
            ) : (
              <ul>
                {recipe.deliveries.map((delivery) => (
                  <Row key={delivery.id}>
                    <span className="min-w-0 wrap-anywhere">
                      <strong>{delivery.productName}</strong>
                      <span className="ml-2 font-mono text-sm text-fg-dim">
                        {amount(delivery.rate, delivery.unit)}
                      </span>
                      <span className="ml-2 text-sm text-fg-dim">
                        von{" "}
                        <Link
                          to={`/werke/${delivery.from.id}`}
                          className="font-bold text-fg underline underline-offset-2"
                        >
                          {delivery.from.name}
                        </Link>
                      </span>
                      {delivery.gap && (
                        <Badge variant="withdrawn" className="ml-2">
                          Unterversorgt: Lieferant{" "}
                          {SUPPLY_GAP_LABELS[delivery.gap]}
                        </Badge>
                      )}
                    </span>
                    <RowActions
                      label={`${delivery.productName} von ${delivery.from.name}`}
                      busy={removeDelivery.isPending}
                      onEdit={() => setDeliveryTarget({ delivery })}
                      onDelete={() => deleteDelivery(delivery)}
                    />
                  </Row>
                ))}
              </ul>
            )}
          </Panel>

          <DistributionPanel recipe={recipe} />
        </div>
      </div>

      {positionTarget && (
        <PositionDialog
          open
          onOpenChange={(open) => !open && setPositionTarget(null)}
          werkId={werkId}
          {...positionTarget}
        />
      )}
      {powerOpen && (
        <PowerDialog
          open
          onOpenChange={setPowerOpen}
          werkId={werkId}
          power={recipe.power}
        />
      )}
      {deliveryTarget && (
        <DeliveryDialog
          open
          onOpenChange={(open) => !open && setDeliveryTarget(null)}
          werkId={werkId}
          delivery={deliveryTarget.delivery}
        />
      )}
    </>
  );
}

function DistributionPanel({ recipe }: { recipe: WerkRecipe }) {
  return (
    <Panel aria-label="Verteilung">
      <PanelHeader>
        <PanelTitle>Verteilung</PanelTitle>
      </PanelHeader>
      {recipe.outputs.length === 0 && recipe.orphanDeliveries.length === 0 ? (
        <Empty>Ohne Ausgänge gibt es nichts zu verteilen.</Empty>
      ) : (
        <ul className="space-y-5">
          {recipe.outputs.map((output) => (
            <li key={output.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="min-w-0 wrap-anywhere">
                  {output.productName}
                  <span className="ml-2 font-mono text-sm font-normal text-fg-dim">
                    {amount(output.rate, output.unit)}
                  </span>
                </strong>
                <CapacityBadge status={output.status} />
              </div>
              <MeterBar
                value={output.planned + output.reserve}
                max={output.rate}
                accent={output.status === "ok" ? "blue" : "orange"}
                ariaLabel={`${output.productName}: verplant und Reserve`}
              />
              {output.deliveries.length === 0 ? (
                <p className="text-sm text-fg-dim">
                  Noch an kein Werk verteilt.
                </p>
              ) : (
                <ul className="text-sm">
                  {output.deliveries.map((delivery) => (
                    <li
                      key={delivery.id}
                      className="flex flex-wrap justify-between gap-x-4"
                    >
                      <Link
                        to={`/werke/${delivery.to.id}`}
                        className="font-bold underline underline-offset-2"
                      >
                        {delivery.to.name}
                      </Link>
                      <span className="font-mono">
                        {amount(delivery.rate, output.unit)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="flex flex-wrap justify-between gap-x-4 font-mono text-sm">
                <span>Rest frei</span>
                <strong>{amount(output.free, output.unit)}</strong>
              </p>
              {output.reserve > 0 && (
                <p className="font-mono text-xs text-fg-dim">
                  Reserve {amount(output.reserve, output.unit)} schon abgezogen.
                </p>
              )}
            </li>
          ))}
          {recipe.orphanDeliveries.map((delivery) => (
            <li key={`orphan-${delivery.id}`} className="space-y-1 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="min-w-0 wrap-anywhere">
                  {delivery.productName}
                </strong>
                <Badge variant="withdrawn">Überbucht</Badge>
              </div>
              <p className="text-fg-dim">
                Dieses Werk erzeugt {delivery.productName} nicht, liefert aber{" "}
                {amount(delivery.rate, delivery.unit)} an{" "}
                <Link
                  to={`/werke/${delivery.to.id}`}
                  className="font-bold underline underline-offset-2"
                >
                  {delivery.to.name}
                </Link>
                .
              </p>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
