import { TEAM_STATUSES, type TeamMember, type TeamStatus } from "@ibso/shared";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  type FormEvent,
  type ReactNode,
  useEffect,
  useId,
  useState,
} from "react";
import {
  Badge,
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
  useToast,
} from "../../../ui";
import { updateTeamMember } from "../api";

export interface EditProfileDialogProps {
  member: TeamMember;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
}

const CLEARANCE_LEVELS = [1, 2, 3, 4, 5] as const;

export function EditProfileDialog({
  member,
  open,
  onOpenChange,
  trigger,
}: EditProfileDialogProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const baseId = useId();

  const [title, setTitle] = useState(member.title);
  const [specialty, setSpecialty] = useState(member.specialty);
  const [favoritePart, setFavoritePart] = useState(member.favoritePart);
  const [motto, setMotto] = useState(member.motto);
  const [bio, setBio] = useState(member.bio);
  const [payGrade, setPayGrade] = useState(member.payGrade);
  const [clearanceLevel, setClearanceLevel] = useState(
    String(member.clearanceLevel),
  );
  const [favoriteResource, setFavoriteResource] = useState(
    member.favoriteResource,
  );
  const [status, setStatus] = useState<TeamStatus>(member.status);

  useEffect(() => {
    if (!open) {
      return;
    }
    setTitle(member.title);
    setSpecialty(member.specialty);
    setFavoritePart(member.favoritePart);
    setMotto(member.motto);
    setBio(member.bio);
    setPayGrade(member.payGrade);
    setClearanceLevel(String(member.clearanceLevel));
    setFavoriteResource(member.favoriteResource);
    setStatus(member.status);
  }, [member, open]);

  const mutation = useMutation({
    mutationFn: () =>
      updateTeamMember(member.slug, {
        title,
        specialty,
        favoritePart,
        motto,
        bio,
        payGrade,
        clearanceLevel: Number(clearanceLevel),
        favoriteResource,
        status,
      }),
    onSuccess: async (updated) => {
      queryClient.setQueryData(["team", "profile", member.slug], updated);
      await queryClient.invalidateQueries({ queryKey: ["team"] });
      toast({
        title: "Akte gespeichert",
        description: `Die Mitarbeiterakte von ${updated.name} wurde aktualisiert.`,
        variant: "success",
      });
      onOpenChange(false);
    },
    onError: (error) => {
      toast({
        title: "Speichern fehlgeschlagen",
        description:
          error instanceof Error
            ? error.message
            : "Die Akte konnte nicht gespeichert werden.",
        variant: "danger",
      });
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutation.mutate();
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent size="lg">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-[var(--space-1)]">
            <span className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
              Mitarbeiterakte
            </span>
            <Badge variant="neutral">{member.personnelNumber}</Badge>
          </div>
          <DialogTitle>{member.name}</DialogTitle>
          <DialogDescription>
            Stammdaten, Einsatzstatus und Sicherheitsfreigabe bearbeiten. Die
            Personalnummer wird automatisch vergeben.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-[var(--space-2)]">
          <div className="grid grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2">
            <Field label="Funktion" htmlFor={`${baseId}-title`}>
              <Input
                id={`${baseId}-title`}
                value={title}
                maxLength={80}
                placeholder="z. B. Leiter Logistik"
                onChange={(event) => setTitle(event.target.value)}
              />
            </Field>

            <Field label="Spezialgebiet" htmlFor={`${baseId}-specialty`}>
              <Input
                id={`${baseId}-specialty`}
                value={specialty}
                maxLength={120}
                placeholder="z. B. Zugnetze"
                onChange={(event) => setSpecialty(event.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2">
            <Field label="Gehaltsstufe" htmlFor={`${baseId}-pay-grade`}>
              <Input
                id={`${baseId}-pay-grade`}
                value={payGrade}
                maxLength={80}
                placeholder="z. B. IBSO-E4"
                onChange={(event) => setPayGrade(event.target.value)}
              />
            </Field>

            <Field
              label="Sicherheitsfreigabe"
              htmlFor={`${baseId}-clearance`}
              hint="Stufe 1 (Grundzugang) bis 5 (Mainframe-Vollzugriff)"
            >
              <Select value={clearanceLevel} onValueChange={setClearanceLevel}>
                <SelectTrigger id={`${baseId}-clearance`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CLEARANCE_LEVELS.map((level) => (
                    <SelectItem key={level} value={String(level)}>
                      Stufe {level}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2">
            <Field label="Lieblingsbauteil" htmlFor={`${baseId}-part`}>
              <Input
                id={`${baseId}-part`}
                value={favoritePart}
                maxLength={120}
                placeholder="z. B. Fließband Mk5"
                onChange={(event) => setFavoritePart(event.target.value)}
              />
            </Field>

            <Field label="Lieblingsressource" htmlFor={`${baseId}-resource`}>
              <Input
                id={`${baseId}-resource`}
                value={favoriteResource}
                maxLength={120}
                placeholder="z. B. Caterium-Erz"
                onChange={(event) => setFavoriteResource(event.target.value)}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 gap-[var(--space-2)] sm:grid-cols-2">
            <Field label="Status" htmlFor={`${baseId}-status`}>
              <Select
                value={status}
                onValueChange={(value) => setStatus(value as TeamStatus)}
              >
                <SelectTrigger id={`${baseId}-status`}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TEAM_STATUSES.map((entry) => (
                    <SelectItem key={entry} value={entry}>
                      {entry}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field label="Motto" htmlFor={`${baseId}-motto`}>
              <Input
                id={`${baseId}-motto`}
                value={motto}
                maxLength={160}
                placeholder="z. B. Kein Engpass bleibt ungestraft."
                onChange={(event) => setMotto(event.target.value)}
              />
            </Field>
          </div>

          <Field label="Über mich" htmlFor={`${baseId}-bio`}>
            <Textarea
              id={`${baseId}-bio`}
              size="short"
              value={bio}
              maxLength={2000}
              placeholder="Zuständigkeiten, Bauprojekte und Besonderheiten …"
              onChange={(event) => setBio(event.target.value)}
            />
          </Field>

          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Abbrechen
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={mutation.isPending}
            >
              {mutation.isPending ? "Speichert …" : "Speichern"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
