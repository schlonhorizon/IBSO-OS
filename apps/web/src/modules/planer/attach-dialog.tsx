import type { CapacityWarning } from "@ibso/shared";
import { calculatePlan, toPlanRequest } from "@ibso/shared/planer";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId, useState } from "react";
import { Link } from "react-router";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
} from "../../ui";
import {
  createWerk,
  fetchPlan,
  fetchWerkRecipe,
  messageFor,
  putWerkPlan,
  werkeKey,
} from "./api";
import { ChoiceField } from "./fields";
import { useWerkOverview } from "./werk-links";
import { werkLabel } from "./werk-source";
import { buildWerkPlanInput } from "./werk-transfer";

const NEW_WERK = "new";

interface Attached {
  werkId: number;
  werkName: string;
  planName: string;
  created: boolean;
  warnings: CapacityWarning[];
}

/** Hängt einen gespeicherten Plan an ein neues oder bestehendes Werk. */
export function AttachToWerkDialog({
  planId,
  planName,
}: {
  planId: number;
  planName: string;
}) {
  const client = useQueryClient();
  const nameId = useId();
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState(NEW_WERK);
  const [newName, setNewName] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [created, setCreated] = useState<{ id: number; name: string }>();
  const [done, setDone] = useState<Attached>();
  const overview = useWerkOverview(open);
  const choices = (overview.data ?? []).filter(
    ({ werk }) => werk.archivedAt === null,
  );
  const chosen = choices.find(({ werk }) => String(werk.id) === target);

  const mutation = useMutation({
    mutationFn: async (): Promise<Attached> => {
      const plan = await fetchPlan(planId);
      let result: ReturnType<typeof calculatePlan>;
      try {
        result = calculatePlan(toPlanRequest(plan.input, plan.progress));
      } catch (error) {
        if (!(error instanceof RangeError)) throw error;
        throw new Error(
          "Die Planung lässt sich nicht berechnen. Öffne sie im Rechner und speichere sie erneut.",
        );
      }
      // Ein bereits angelegtes Werk wird bei einem erneuten Versuch weiterverwendet.
      const werk =
        target === NEW_WERK
          ? (created ?? (await createWerk(newName.trim())))
          : chosen?.werk;
      if (!werk) throw new Error("Bitte wähle ein Werk.");
      if (target === NEW_WERK) setCreated({ id: werk.id, name: werk.name });
      const recipe =
        target === NEW_WERK ? undefined : await fetchWerkRecipe(werk.id);
      const saved = await putWerkPlan(
        werk.id,
        buildWerkPlanInput({
          planId,
          title: plan.name,
          input: plan.input,
          result,
          generationMw: recipe?.power.generationMw,
        }),
      );
      return {
        werkId: werk.id,
        werkName: werk.name,
        planName: plan.name,
        created: target === NEW_WERK,
        warnings: saved.warnings,
      };
    },
    onSettled: () => void client.invalidateQueries({ queryKey: werkeKey }),
    onSuccess: setDone,
  });

  function reset() {
    setTarget(NEW_WERK);
    setNewName(planName.slice(0, 80));
    setConfirming(false);
    setCreated(undefined);
    setDone(undefined);
    mutation.reset();
  }

  function submit() {
    if (mutation.isPending) return;
    if (target === NEW_WERK ? !newName.trim() : !chosen) return;
    if (chosen?.hasRecipe && !confirming) {
      setConfirming(true);
      return;
    }
    mutation.mutate();
  }

  const replaced = chosen?.planTitle
    ? `die Planung „${chosen.planTitle}“`
    : "sein einfaches Rezept";

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (mutation.isPending) return;
        setOpen(next);
        if (next) reset();
      }}
    >
      <DialogTrigger asChild>
        <Button>An Werk hängen</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>An Werk hängen</DialogTitle>
          <DialogDescription className="wrap-anywhere">
            Überträgt „{planName}“ mit Stufen, Eingängen, Ausgängen und Strom
            ans Werk.
          </DialogDescription>
        </DialogHeader>
        {done ? (
          <div className="grid gap-[var(--space-2)]">
            <p role="status" className="wrap-anywhere">
              „{done.planName}“ hängt jetzt am Werk „{done.werkName}“
              {done.created ? " (neu angelegt)" : ""}.
            </p>
            {done.warnings.length > 0 && (
              <ul className="grid gap-[var(--space-1)]" aria-label="Warnungen">
                {done.warnings.map((warning) => (
                  <li
                    key={warning.message}
                    role="status"
                    className="wrap-anywhere font-bold text-danger"
                  >
                    {warning.message}
                  </li>
                ))}
              </ul>
            )}
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="ghost">Schließen</Button>
              </DialogClose>
              <Button variant="primary" asChild>
                <Link to={`/werke/${done.werkId}`}>Zum Werk</Link>
              </Button>
            </DialogFooter>
          </div>
        ) : confirming && chosen ? (
          <div className="grid gap-[var(--space-2)]">
            <p role="alert" className="wrap-anywhere">
              Das Werk „{chosen.werk.name}“ hat bereits {replaced}. Beim
              Anhängen ersetzt „{planName}“ Positionen, Strom und bezogene
              Lieferungen des Werks.
            </p>
            {mutation.isError && (
              <p className="text-danger" role="alert">
                {messageFor(mutation.error)}
              </p>
            )}
            <DialogFooter>
              <Button
                variant="ghost"
                disabled={mutation.isPending}
                onClick={() => setConfirming(false)}
              >
                Zurück
              </Button>
              <Button
                variant="danger"
                disabled={mutation.isPending}
                onClick={() => mutation.mutate()}
              >
                Rezept ersetzen
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="grid gap-[var(--space-2)]"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <ChoiceField
              label="Werk"
              value={target}
              disabled={mutation.isPending || Boolean(created)}
              options={[
                { value: NEW_WERK, label: "Neues Werk anlegen" },
                ...choices.map(({ werk }) => ({
                  value: String(werk.id),
                  label: werkLabel(werk),
                })),
              ]}
              onChange={setTarget}
            />
            {overview.isError && (
              <p className="text-danger" role="alert">
                Die Werke konnten nicht geladen werden.
              </p>
            )}
            {target === NEW_WERK ? (
              <Field label="Name des neuen Werks" htmlFor={nameId} required>
                <Input
                  id={nameId}
                  value={newName}
                  maxLength={80}
                  disabled={mutation.isPending || Boolean(created)}
                  onChange={(event) => setNewName(event.target.value)}
                />
              </Field>
            ) : (
              chosen?.hasRecipe && (
                <p className="text-sm text-fg-dim wrap-anywhere">
                  Das Werk hat schon {replaced}. Vor dem Ersetzen fragt der
                  Planer noch einmal nach.
                </p>
              )
            )}
            {created && (
              <p role="status" className="text-sm text-fg-dim wrap-anywhere">
                Das Werk „{created.name}“ ist angelegt. Die Übertragung der
                Planung lässt sich erneut versuchen.
              </p>
            )}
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
                disabled={
                  mutation.isPending ||
                  (target === NEW_WERK ? !newName.trim() : !chosen)
                }
              >
                An Werk hängen
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
