import type { Werk, WerkStatus } from "@ibso/shared";
import { type FormEvent, useState } from "react";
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
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  useToast,
} from "../../ui";
import {
  SavedWithoutImageError,
  useProfileOptionsQuery,
  useSaveWerkMutation,
} from "./api";
import { WERK_STATUS_LABELS, WERK_STATUSES } from "./status";

const NONE = "__none";

export interface WerkFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  werk?: Werk;
  onSaved?: (werk: Werk) => void;
}

export function WerkFormDialog({
  open,
  onOpenChange,
  ...rest
}: WerkFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="lg" mobileFullscreen>
        {open && <WerkForm onClose={() => onOpenChange(false)} {...rest} />}
      </DialogContent>
    </Dialog>
  );
}

function WerkForm({
  werk,
  onSaved,
  onClose,
}: Pick<WerkFormDialogProps, "werk" | "onSaved"> & { onClose: () => void }) {
  const { toast } = useToast();
  const save = useSaveWerkMutation();
  const profiles = useProfileOptionsQuery();
  const [name, setName] = useState(werk?.name ?? "");
  const [description, setDescription] = useState(werk?.description ?? "");
  const [status, setStatus] = useState<WerkStatus>(werk?.status ?? "geplant");
  const [responsible, setResponsible] = useState(
    werk?.responsible ? String(werk.responsible.id) : NONE,
  );
  const [image, setImage] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    save.mutate(
      {
        id: werk?.id,
        image,
        input: {
          name,
          description,
          status,
          responsibleId: responsible === NONE ? null : Number(responsible),
        },
      },
      {
        onSuccess: (saved) => {
          toast({
            title: werk ? "Werk aktualisiert" : "Werk eingetragen",
            description: saved.name,
          });
          onSaved?.(saved);
          onClose();
        },
        onError: (failure) => {
          if (failure instanceof SavedWithoutImageError) {
            toast({
              title: "Werk gespeichert, Titelbild abgelehnt",
              description: failure.message,
              variant: "danger",
            });
            onSaved?.(failure.werk);
            onClose();
            return;
          }
          setError(failure.message);
        },
      },
    );
  }

  return (
    <form onSubmit={submit} className="flex min-w-0 flex-col gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>{werk ? "Werk bearbeiten" : "Werk eintragen"}</DialogTitle>
        <DialogDescription>
          Angaben zum Produktionsgebäude. Pflichtfelder sind mit * markiert.
        </DialogDescription>
      </DialogHeader>
      <Field label="Name" htmlFor="werk-name" required>
        <Input
          id="werk-name"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
        />
      </Field>
      <Field label="Beschreibung" htmlFor="werk-description">
        <Textarea
          id="werk-description"
          size="short"
          value={description}
          maxLength={2000}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Status" htmlFor="werk-status">
          <Select
            value={status}
            onValueChange={(value) => setStatus(value as WerkStatus)}
          >
            <SelectTrigger id="werk-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {WERK_STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {WERK_STATUS_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Verantwortlich" htmlFor="werk-responsible">
          <Select value={responsible} onValueChange={setResponsible}>
            <SelectTrigger id="werk-responsible">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>– Niemand –</SelectItem>
              {(profiles.data ?? []).map((profile) => (
                <SelectItem key={profile.id} value={String(profile.id)}>
                  {profile.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <Field
        label="Titelbild"
        htmlFor="werk-image"
        hint="JPEG, PNG oder WebP, höchstens 5 MB. Ein neues Bild ersetzt das bisherige."
      >
        <Input
          id="werk-image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setImage(event.target.files?.[0] ?? null)}
        />
      </Field>
      {error && (
        <p role="alert" className="font-mono text-sm font-medium text-danger">
          {error}
        </p>
      )}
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
