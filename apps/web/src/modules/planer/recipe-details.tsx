import { Badge } from "../../ui";
import {
  buildingName,
  itemName,
  type RecipeFlow,
  rateLabel,
  recipeDetails,
} from "./catalog";

function FlowList({
  title,
  flows,
}: {
  title: string;
  flows: readonly RecipeFlow[];
}) {
  return (
    <div className="min-w-0">
      <dt className="font-bold">{title}</dt>
      <dd>
        <ul className="grid gap-[var(--space-1)]">
          {flows.map(({ itemId, perMinute, byproduct }) => (
            <li
              key={itemId}
              className="flex flex-wrap items-center gap-[var(--space-1)] wrap-anywhere"
            >
              <span>
                {itemName(itemId)} · {rateLabel(itemId, perMinute)}
              </span>
              {byproduct && <Badge variant="accent">Nebenprodukt</Badge>}
            </li>
          ))}
        </ul>
      </dd>
    </div>
  );
}

export function RecipeDetails({ recipeId }: { recipeId: string }) {
  const details = recipeDetails(recipeId);
  if (!details) {
    return (
      <p className="text-fg-dim">Für dieses Rezept liegen keine Mengen vor.</p>
    );
  }
  const main = details.outputs.filter((flow) => !flow.byproduct);
  const side = details.outputs.filter((flow) => flow.byproduct);
  return (
    <dl className="grid gap-[var(--space-1)] sm:grid-cols-2">
      <FlowList title="Eingaben pro Minute" flows={details.inputs} />
      <div className="grid min-w-0 gap-[var(--space-1)]">
        <FlowList title="Hauptprodukt pro Minute" flows={main} />
        {side.length > 0 && (
          <FlowList title="Nebenprodukte pro Minute" flows={side} />
        )}
      </div>
      {details.machines.length > 0 && (
        <div className="sm:col-span-2">
          <dt className="inline font-bold">Maschine: </dt>
          <dd className="inline">
            {details.machines.map(buildingName).join(", ")}
          </dd>
        </div>
      )}
    </dl>
  );
}
