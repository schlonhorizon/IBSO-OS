import { type Group, groupOf, type Series } from "@ibso/shared";
import { Trash2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import {
  Button,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  Input,
  Textarea,
  useToast,
} from "../../../ui";
import {
  useCreateSeriesMutation,
  useDeleteSeriesMutation,
  useRenameGroupMutation,
  useUpdateSeriesMutation,
} from "../api";
import { groupTitleOf, suggestSeriesCode } from "../utils";

export interface SeriesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groupCode: number | null;
  existing?: Series | null;
  allSeries: readonly Series[];
  groups: readonly Group[];
  onDeleted?: () => void;
}

export function SeriesDialog({
  open,
  onOpenChange,
  groupCode,
  existing = null,
  allSeries,
  groups,
  onDeleted,
}: SeriesDialogProps) {
  const [code, setCode] = useState("");
  const [groupTitle, setGroupTitle] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const createMutation = useCreateSeriesMutation();
  const updateMutation = useUpdateSeriesMutation();
  const deleteMutation = useDeleteSeriesMutation();
  const renameGroupMutation = useRenameGroupMutation();
  const { toast } = useToast();

  useEffect(() => {
    if (!open) {
      return;
    }
    setConfirmingDelete(false);
    if (existing) {
      setCode(String(existing.code));
      setTitle(existing.title);
      setDescription(existing.description);
      setGroupTitle("");
    } else {
      setCode(suggestSeriesCode(allSeries, groupCode));
      setTitle("");
      setDescription("");
      setGroupTitle("");
    }
  }, [open, existing, groupCode, allSeries]);

  const showGroupNameField =
    !existing && (groupCode === null || !groupTitleOf(groups, groupCode));
  const isBusy =
    createMutation.isPending ||
    updateMutation.isPending ||
    deleteMutation.isPending ||
    renameGroupMutation.isPending;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    try {
      if (existing) {
        await updateMutation.mutateAsync({
          code: existing.code,
          input: { title, description },
        });
        toast({ title: "Reihe gespeichert", variant: "success" });
      } else {
        const numericCode = Number.parseInt(code, 10);
        const created = await createMutation.mutateAsync({
          code: numericCode,
          title,
          description,
        });
        const trimmedGroupTitle = groupTitle.trim();
        const targetGroup = groupOf(created.code);
        if (trimmedGroupTitle && !groupTitleOf(groups, targetGroup)) {
          await renameGroupMutation.mutateAsync({
            code: targetGroup,
            input: { title: trimmedGroupTitle },
          });
        }
        toast({
          title: `IBSO ${created.code} angelegt`,
          variant: "success",
        });
      }
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Aktion fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  async function handleDelete() {
    if (!existing) {
      return;
    }
    try {
      await deleteMutation.mutateAsync(existing.code);
      toast({
        title: `Reihe IBSO ${existing.code} gelöscht`,
        variant: "success",
      });
      onOpenChange(false);
      onDeleted?.();
    } catch (error) {
      toast({
        title: "Löschen fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        {confirmingDelete && existing ? (
          <div>
            <DialogHeader>
              <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-danger">
                Löschen bestätigen
              </p>
              <DialogTitle>IBSO {existing.code} löschen?</DialogTitle>
              <DialogDescription className="wrap-anywhere">
                Die leere Reihe „{existing.title}“ wird dauerhaft entfernt.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button
                variant="ghost"
                onClick={() => setConfirmingDelete(false)}
                disabled={isBusy}
              >
                Abbrechen
              </Button>
              <Button
                variant="danger"
                onClick={() => void handleDelete()}
                disabled={isBusy}
              >
                <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                Endgültig löschen
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            onSubmit={(event) => void handleSubmit(event)}
            className="space-y-4"
          >
            <DialogHeader>
              <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
                {existing ? "Reihe bearbeiten" : "Neue Normreihe"}
              </p>
              <DialogTitle>
                {existing ? `IBSO ${existing.code}` : "Reihe anlegen"}
              </DialogTitle>
              <DialogDescription>
                {existing
                  ? "Bezeichnung und Beschreibung der Normreihe anpassen."
                  : "Neue Hunderter-Reihe für Baupläne registrieren."}
              </DialogDescription>
            </DialogHeader>

            <Field
              label="Reihennummer"
              htmlFor="normen-series-code"
              required={!existing}
              hint="Hunderter, z. B. 2200. Normen darin bekommen 2201, 2202 …"
            >
              <Input
                id="normen-series-code"
                type="number"
                mono
                min={1000}
                max={9900}
                step={100}
                value={code}
                onChange={(event) => setCode(event.target.value)}
                disabled={Boolean(existing)}
                required={!existing}
              />
            </Field>

            {showGroupNameField && (
              <Field
                label="Name der Hauptgruppe (optional)"
                htmlFor="normen-series-group-title"
                hint="Wird nur gesetzt, wenn die Hauptgruppe noch keinen Namen hat."
              >
                <Input
                  id="normen-series-group-title"
                  maxLength={200}
                  value={groupTitle}
                  onChange={(event) => setGroupTitle(event.target.value)}
                  placeholder="z. B. Energie"
                />
              </Field>
            )}

            <Field label="Bezeichnung" htmlFor="normen-series-title" required>
              <Input
                id="normen-series-title"
                maxLength={200}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="z. B. Energieversorgung"
                required
              />
            </Field>

            <Field
              label="Beschreibung (optional)"
              htmlFor="normen-series-description"
            >
              <Textarea
                id="normen-series-description"
                size="short"
                maxLength={2000}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </Field>

            <DialogFooter className="justify-between">
              <div>
                {existing && existing.normCount === 0 && (
                  <Button
                    variant="danger"
                    onClick={() => setConfirmingDelete(true)}
                    disabled={isBusy}
                  >
                    <Trash2 className="h-4 w-4" strokeWidth={2.25} />
                    Löschen
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap gap-3">
                <DialogClose asChild>
                  <Button variant="ghost">Abbrechen</Button>
                </DialogClose>
                <Button type="submit" variant="primary" disabled={isBusy}>
                  {existing ? "Speichern" : "Reihe anlegen"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
