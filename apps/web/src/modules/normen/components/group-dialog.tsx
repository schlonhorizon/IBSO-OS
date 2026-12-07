import { groupLabel } from "@ibso/shared";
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
  useToast,
} from "../../../ui";
import { useRenameGroupMutation } from "../api";

export interface GroupDialogProps {
  groupCode: number | null;
  currentTitle: string;
  onOpenChange: (open: boolean) => void;
}

export function GroupDialog({
  groupCode,
  currentTitle,
  onOpenChange,
}: GroupDialogProps) {
  const [title, setTitle] = useState(currentTitle);
  const renameMutation = useRenameGroupMutation();
  const { toast } = useToast();

  useEffect(() => {
    if (groupCode !== null) {
      setTitle(currentTitle);
    }
  }, [currentTitle, groupCode]);

  const open = groupCode !== null;
  const label = groupCode !== null ? groupLabel(groupCode) : "";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (groupCode === null) {
      return;
    }
    try {
      await renameMutation.mutateAsync({
        code: groupCode,
        input: { title },
      });
      toast({ title: "Hauptgruppe gespeichert", variant: "success" });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: "Speichern fehlgeschlagen",
        description:
          error instanceof Error ? error.message : "Unbekannter Fehler.",
        variant: "danger",
      });
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={(event) => void handleSubmit(event)}>
          <DialogHeader>
            <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
              Hauptgruppe
            </p>
            <DialogTitle>{label} benennen</DialogTitle>
            <DialogDescription>
              Erscheint als „{label} - Name“. Leer lassen entfernt den Namen.
            </DialogDescription>
          </DialogHeader>

          <Field
            label="Name"
            htmlFor="normen-group-title"
            hint={`Erscheint als „${label} - Name“.`}
          >
            <Input
              id="normen-group-title"
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="z. B. Energie"
            />
          </Field>

          <DialogFooter>
            <DialogClose asChild>
              <Button variant="ghost">Abbrechen</Button>
            </DialogClose>
            <Button
              type="submit"
              variant="primary"
              disabled={renameMutation.isPending}
            >
              Speichern
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
