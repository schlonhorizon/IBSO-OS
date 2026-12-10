import type { PlanInput, Progress } from "@ibso/shared/planer";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Link } from "react-router";
import {
  Badge,
  Button,
  Card,
  CardTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
} from "../../ui";
import {
  deletePlan,
  fetchPlan,
  fetchPlans,
  fetchWerkOverview,
  messageFor,
  plansKey,
  progressKey,
  type SavedPlan,
  savePlan,
  unlinkWerkPlan,
  werkeKey,
  werkOverviewKey,
} from "./api";
import { AttachToWerkDialog } from "./attach-dialog";
import { formatNumber } from "./catalog";
import { statusLabels } from "./result-panel";
import { powerLabel } from "./stage-card";
import { useWerkOverview } from "./werk-links";

const date = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short",
});

export type PlanToSave = {
  input: PlanInput;
  sourcePlanId?: number;
  expectedProgress?: Progress;
};

export function PlanNameDialog<Result = SavedPlan>({
  label,
  description = "Der Plan wird für die Gruppe gespeichert.",
  initialName = "",
  prepare,
  persist,
  onSaved,
}: {
  label: string;
  description?: string;
  initialName?: string;
  prepare: () => PlanToSave | Promise<PlanToSave>;
  /** Speichert den Plan; ohne Angabe wird ein neuer Plan angelegt. */
  persist?: (name: string, plan: PlanToSave) => Promise<Result>;
  onSaved: (result: Result) => void;
}) {
  const client = useQueryClient();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const mutation = useMutation({
    mutationFn: async () => {
      const plan = await prepare();
      return persist
        ? persist(name, plan)
        : ((await savePlan(
            name,
            plan.input,
            plan.sourcePlanId,
            plan.expectedProgress,
          )) as Result);
    },
    onError: () => {
      void client.invalidateQueries({ queryKey: progressKey });
      void client.invalidateQueries({ queryKey: plansKey });
    },
    onSuccess: (result) => {
      void client.invalidateQueries({ queryKey: plansKey });
      setOpen(false);
      onSaved(result);
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        setOpen(next);
        if (next) {
          setName(initialName);
          mutation.reset();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button>{label}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!mutation.isPending && name.trim()) mutation.mutate();
          }}
        >
          <Field label="Planname" htmlFor={id} required>
            <Input
              id={id}
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              disabled={mutation.isPending}
            />
          </Field>
          {mutation.isError && (
            <p className="text-danger" role="alert">
              {messageFor(mutation.error)}
            </p>
          )}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost" disabled={mutation.isPending}>
                Abbrechen
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant="primary"
              disabled={!name.trim() || mutation.isPending}
            >
              Speichern
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  id,
  name,
  onDeleted,
}: {
  id: number;
  name: string;
  onDeleted: () => void;
}) {
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const overview = useWerkOverview(open);
  const attached = (overview.data ?? []).filter(({ planId }) => planId === id);
  const mutation = useMutation({
    mutationFn: async () => {
      // Erst die Verknüpfung lösen, aus frischen Daten: Das Werk behält seine
      // zuletzt übernommenen Positionen als einfaches Rezept.
      const current = await client.fetchQuery({
        queryKey: werkOverviewKey,
        queryFn: ({ signal }) => fetchWerkOverview(signal),
        staleTime: 0,
      });
      for (const { werk, planId } of current) {
        if (planId === id) await unlinkWerkPlan(werk.id);
      }
      await deletePlan(id);
    },
    onSettled: () => void client.invalidateQueries({ queryKey: werkeKey }),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: plansKey });
      setOpen(false);
      onDeleted();
    },
  });
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        setOpen(next);
        if (next) mutation.reset();
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost">Löschen</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Plan löschen?</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            „{name}“ wird für die gesamte Gruppe gelöscht.
          </DialogDescription>
        </DialogHeader>
        {attached.length > 0 && (
          <p role="status" className="wrap-anywhere">
            Der Plan hängt am Werk{" "}
            {attached.map(({ werk }) => `„${werk.name}“`).join(", ")}. Beim
            Löschen löst der Planer die Verknüpfung zuerst. Das Werk behält
            seine zuletzt übernommenen Positionen als einfaches Rezept.
          </p>
        )}
        {mutation.isError && (
          <p className="text-danger" role="alert">
            {messageFor(mutation.error)}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button disabled={mutation.isPending}>Abbrechen</Button>
          </DialogClose>
          <Button
            variant="danger"
            disabled={mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            Plan löschen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function PlansPanel({
  onOpen,
  notice,
  onNotice,
  onDeleted,
  inWerkContext = false,
}: {
  onOpen: (plan: SavedPlan) => void;
  notice: string;
  onNotice: (notice: string) => void;
  /** Ein Plan wurde gelöscht, nachdem seine Werk-Verknüpfungen gelöst waren. */
  onDeleted?: (id: number) => void;
  /** Im Werk-Kontext hängt der Planer nur über „Im Werk speichern“ an. */
  inWerkContext?: boolean;
}) {
  const query = useQuery({
    queryKey: plansKey,
    queryFn: ({ signal }) => fetchPlans(signal),
  });
  const overview = useWerkOverview();
  const opening = useMutation({ mutationFn: fetchPlan, onSuccess: onOpen });

  if (query.isPending) return <LoadingState label="Pläne werden geladen …" />;
  if (query.isError)
    return (
      <ErrorState
        message={messageFor(query.error)}
        onRetry={() => void query.refetch()}
      />
    );

  return (
    <div className="grid gap-[var(--space-2)]">
      {notice && (
        <p role="status" className="wrap-anywhere">
          {notice}
        </p>
      )}
      {opening.isError && (
        <p className="text-danger" role="alert">
          {messageFor(opening.error)}
        </p>
      )}
      {query.data.length ? (
        <ul className="grid gap-[var(--space-2)] lg:grid-cols-2">
          {query.data.map(
            ({ id, name, createdAt, creatorName, totals, canDelete }) => (
              <li className="min-w-0" key={id}>
                <Card className="grid h-full gap-[var(--space-2)] p-[var(--space-2)]">
                  <div>
                    <CardTitle>{name}</CardTitle>
                    <p className="wrap-anywhere text-sm text-fg-dim">
                      {creatorName} ·{" "}
                      <time dateTime={createdAt}>
                        {date.format(new Date(createdAt))}
                      </time>
                    </p>
                  </div>
                  <p className="text-sm">
                    {statusLabels[totals.status]} ·{" "}
                    {formatNumber(totals.machineCount)} Maschinen ·{" "}
                    {powerLabel(totals.powerMw)}
                  </p>
                  {(overview.data ?? [])
                    .filter(({ planId }) => planId === id)
                    .map(({ werk }) => (
                      <p
                        key={werk.id}
                        className="flex flex-wrap items-center gap-[var(--space-1)] text-sm"
                      >
                        <Badge variant="valid">Am Werk</Badge>
                        <Link
                          className="wrap-anywhere underline"
                          to={`/werke/${werk.id}`}
                        >
                          {werk.name}
                        </Link>
                      </p>
                    ))}
                  <div className="flex flex-wrap items-end gap-[var(--space-1)]">
                    <Button
                      variant="primary"
                      onClick={() => opening.mutate(id)}
                      disabled={opening.isPending}
                    >
                      Öffnen
                    </Button>
                    <PlanNameDialog
                      label="Duplizieren"
                      initialName={`${name.slice(0, 92)} (Kopie)`}
                      prepare={async () => {
                        const plan = await fetchPlan(id);
                        return { input: plan.input, sourcePlanId: id };
                      }}
                      onSaved={(plan) =>
                        onNotice(`„${plan.name}“ wurde dupliziert.`)
                      }
                    />
                    {!inWerkContext && (
                      <AttachToWerkDialog planId={id} planName={name} />
                    )}
                    {canDelete && (
                      <DeleteDialog
                        id={id}
                        name={name}
                        onDeleted={() => {
                          onNotice(`„${name}“ wurde gelöscht.`);
                          onDeleted?.(id);
                        }}
                      />
                    )}
                  </div>
                </Card>
              </li>
            ),
          )}
        </ul>
      ) : (
        <EmptyState
          title="Keine gespeicherten Pläne"
          description="Berechne einen Plan und speichere ihn im Reiter Rechner."
        />
      )}
    </div>
  );
}
