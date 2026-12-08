import type { PlanInput, Progress } from "@ibso/shared/planer";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import {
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
  messageFor,
  plansKey,
  progressKey,
  type SavedPlan,
  savePlan,
} from "./api";
import { formatNumber } from "./catalog";
import { statusLabels } from "./result-panel";
import { powerLabel } from "./stage-card";

const date = new Intl.DateTimeFormat("de-DE", {
  dateStyle: "medium",
  timeStyle: "short",
});

type PlanToSave = {
  input: PlanInput;
  sourcePlanId?: number;
  expectedProgress?: Progress;
};

export function PlanNameDialog({
  label,
  initialName = "",
  prepare,
  onSaved,
}: {
  label: string;
  initialName?: string;
  prepare: () => PlanToSave | Promise<PlanToSave>;
  onSaved: (plan: SavedPlan) => void;
}) {
  const client = useQueryClient();
  const id = useId();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const mutation = useMutation({
    mutationFn: async () => {
      const { input, sourcePlanId, expectedProgress } = await prepare();
      return savePlan(name, input, sourcePlanId, expectedProgress);
    },
    onError: () => void client.invalidateQueries({ queryKey: progressKey }),
    onSuccess: (plan) => {
      void client.invalidateQueries({ queryKey: plansKey });
      setOpen(false);
      onSaved(plan);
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
          <DialogDescription>
            Der Plan wird für die Gruppe gespeichert.
          </DialogDescription>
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
  const mutation = useMutation({
    mutationFn: () => deletePlan(id),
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
}: {
  onOpen: (plan: SavedPlan) => void;
  notice: string;
  onNotice: (notice: string) => void;
}) {
  const query = useQuery({
    queryKey: plansKey,
    queryFn: ({ signal }) => fetchPlans(signal),
  });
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
                    {canDelete && (
                      <DeleteDialog
                        id={id}
                        name={name}
                        onDeleted={() => onNotice(`„${name}“ wurde gelöscht.`)}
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
