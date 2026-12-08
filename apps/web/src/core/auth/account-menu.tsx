import {
  profileNameSchema,
  profilePhotoMaxBytes,
  rudolfSlug,
  type SessionProfile,
  skinInfo,
} from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type FormEvent, useRef, useState } from "react";
import { Link } from "react-router";
import {
  Avatar,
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
  useToast,
} from "../../ui";
import {
  AuthError,
  authMessage,
  createProfile,
  fetchLoginProfiles,
  fetchOwnSkins,
  resetPin,
  selectOwnSkin,
  unlockProfile,
  updatePin,
} from "../api";
import { PhotoCrop } from "./photo-crop";
import { ResetForm } from "./reset-form";
import { loginProfilesQueryKey } from "./screens";

type View = "reset" | "menu" | "create" | "manage" | "pin" | "skin";
const titles: Record<View, string> = {
  menu: "Benutzerkonto",
  reset: "Testbereich",
  create: "Kollegen einstellen",
  manage: "Anmeldeprofile verwalten",
  pin: "PIN ändern",
  skin: "Anmelde-Skin",
};

const ownSkinsQueryKey = ["own-skins"];

export function AccountMenu({
  profile,
  onLogout,
  onSwitch,
  onPinChanged,
  onSessionRevoked,
}: {
  profile: SessionProfile;
  onLogout: () => Promise<void>;
  onSwitch: () => Promise<void>;
  onPinChanged: (profile: SessionProfile) => void;
  onSessionRevoked: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("menu");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string>();
  const { toast } = useToast();

  function closeAfter(message: string) {
    setOpen(false);
    toast({ title: message, variant: "success" });
  }

  async function leave(action: () => Promise<void>) {
    setWorking(true);
    setError(undefined);
    try {
      await action();
    } catch (error) {
      setError(authMessage(error));
      setWorking(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (working) return;
        if (next) {
          setView("menu");
          setError(undefined);
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          title={profile.name}
          aria-label={`Benutzerkonto: ${profile.name}`}
        >
          <Avatar
            size="sm"
            src={profile.photo}
            alt=""
            fallback={profile.name.slice(0, 2)}
          />
        </Button>
      </DialogTrigger>
      <DialogContent size={view === "create" ? "lg" : "md"}>
        <DialogHeader>
          <DialogTitle>{titles[view]}</DialogTitle>
          <DialogDescription>
            {view === "menu"
              ? profile.name
              : {
                  reset: "Spielstand auf Startwerte zurücksetzen.",
                  create: "Profilfoto zuschneiden und eine Start-PIN vergeben.",
                  manage: "Eine Sperre aufheben oder eine neue PIN vergeben.",
                  pin: "Eine neue 4-stellige PIN für dein Profil festlegen.",
                  skin: "Der Skin erscheint bei der Anmeldung deines Profils.",
                }[view]}
          </DialogDescription>
        </DialogHeader>
        {view === "menu" && (
          <div className="grid gap-2">
            <Button asChild>
              <Link
                to={`/profil/${profile.slug}`}
                onClick={(event) => {
                  if (working) {
                    event.preventDefault();
                    return;
                  }
                  setOpen(false);
                }}
              >
                Mein Profil
              </Link>
            </Button>
            <Button disabled={working} onClick={() => void leave(onSwitch)}>
              Benutzer wechseln
            </Button>
            <Button disabled={working} onClick={() => setView("skin")}>
              Anmelde-Skin
            </Button>
            {profile.slug !== rudolfSlug && (
              <Button disabled={working} onClick={() => setView("pin")}>
                PIN ändern
              </Button>
            )}
            {profile.isAdmin && (
              <>
                <Button disabled={working} onClick={() => setView("create")}>
                  Kollegen einstellen
                </Button>
                <Button disabled={working} onClick={() => setView("manage")}>
                  Anmeldeprofile verwalten
                </Button>
                <Button variant="danger" onClick={() => setView("reset")}>
                  Testbereich
                </Button>
              </>
            )}
            <Button
              disabled={working}
              variant="danger"
              onClick={() => void leave(onLogout)}
            >
              Abmelden
            </Button>
            <FormError message={error} />
          </div>
        )}
        {view === "skin" && <SkinPicker />}
        {view === "reset" && profile.isAdmin && <ResetForm />}
        {view === "create" && (
          <HireForm onCreated={() => closeAfter("Anmeldeprofil erstellt")} />
        )}
        {view === "manage" && <ManageProfiles onResetSelf={onSessionRevoked} />}
        {view === "pin" && (
          <PersonalPinForm
            onSessionRevoked={onSessionRevoked}
            onChanged={(updated) => {
              onPinChanged(updated);
              closeAfter("PIN geändert");
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function SkinPicker() {
  const queryClient = useQueryClient();
  const own = useQuery({
    queryKey: ownSkinsQueryKey,
    queryFn: fetchOwnSkins,
    retry: false,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { toast } = useToast();

  async function choose(skin: string) {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      queryClient.setQueryData(ownSkinsQueryKey, await selectOwnSkin(skin));
      await queryClient.invalidateQueries({ queryKey: loginProfilesQueryKey });
      toast({ title: "Skin gewählt", variant: "success" });
    } catch (error) {
      setError(authMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-2">
      {own.isPending && <p className="font-mono text-sm">Wird geladen …</p>}
      {own.data?.unlocked.map((id) => {
        const selected = id === own.data.selected;
        const info = skinInfo(id);
        return (
          <Button
            key={id}
            aria-pressed={selected}
            disabled={busy}
            onClick={() => void choose(id)}
            className="justify-start gap-3 text-left aria-pressed:border-accent aria-pressed:bg-hover"
          >
            <span
              data-skin={id}
              aria-hidden="true"
              className="grid size-10 shrink-0 place-items-center border-[length:var(--border)] border-neon bg-bg"
            >
              <span className="size-4 bg-orange" />
            </span>
            <span className="min-w-0">
              {info?.name ?? id}
              <span className="block font-medium normal-case tracking-normal text-fg-dim">
                {info?.description ?? "Ohne Beschreibung."}
              </span>
            </span>
          </Button>
        );
      })}
      <FormError
        message={error ?? (own.isError ? authMessage(own.error) : undefined)}
      />
      {own.isError && (
        <Button onClick={() => void own.refetch()}>Skins erneut laden</Button>
      )}
    </div>
  );
}

function FormError({ message }: { message?: string }) {
  return message ? (
    <p role="alert" className="font-mono text-sm text-danger">
      {message}
    </p>
  ) : null;
}

function PinInput({
  id,
  label,
  isNew = false,
}: {
  id: string;
  label: string;
  isNew?: boolean;
}) {
  return (
    <Field htmlFor={id} label={label} required hint="4 Ziffern">
      <Input
        id={id}
        name={id}
        type="password"
        inputMode="numeric"
        autoComplete={isNew ? "new-password" : "current-password"}
        pattern="[0-9]{4}"
        maxLength={4}
        mono
      />
    </Field>
  );
}

function HireForm({ onCreated }: { onCreated: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const queryClient = useQueryClient();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!ready || !canvas.current || busy) return;
    const name = profileNameSchema.safeParse(form.get("name"));
    if (!name.success) {
      setError("Bitte einen Namen angeben.");
      return;
    }
    let photo = canvas.current.toDataURL("image/jpeg", 0.88).split(",")[1];
    if (photo.length > Math.ceil(profilePhotoMaxBytes / 3) * 4) {
      photo = canvas.current.toDataURL("image/jpeg", 0.68).split(",")[1];
    }
    setBusy(true);
    setError(undefined);
    try {
      await createProfile(
        name.data,
        String(form.get("staff-start-pin")),
        photo,
      );
      await queryClient.invalidateQueries({ queryKey: loginProfilesQueryKey });
      onCreated();
    } catch (error) {
      setError(authMessage(error));
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <Field htmlFor="staff-name" label="Name" required>
        <Input id="staff-name" name="name" maxLength={80} disabled={busy} />
      </Field>
      <PhotoCrop canvas={canvas} onReady={setReady} disabled={busy} />
      <PinInput id="staff-start-pin" label="Start-PIN" isNew />
      <FormError message={error} />
      <DialogFooter>
        <Button type="submit" variant="primary" disabled={!ready || busy}>
          {busy ? "Wird gespeichert …" : "Profil anlegen"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function PersonalPinForm({
  onChanged,
  onSessionRevoked,
}: {
  onChanged: (profile: SessionProfile) => void;
  onSessionRevoked: () => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { toast } = useToast();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const pin = String(form.get("new-pin"));
    if (pin !== form.get("confirm-pin")) {
      setError("Die PINs stimmen nicht überein.");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      onChanged(await updatePin(pin, String(form.get("current-pin"))));
    } catch (error) {
      if (
        error instanceof AuthError &&
        (error.code === "session_required" || error.code === "profile_locked")
      ) {
        toast({ title: error.message, variant: "danger" });
        await onSessionRevoked();
        return;
      }
      setError(authMessage(error));
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(event) => void submit(event)}>
      <PinInput id="current-pin" label="Aktuelle PIN" />
      <PinInput id="new-pin" label="Neue PIN" isNew />
      <PinInput id="confirm-pin" label="Neue PIN bestätigen" isNew />
      <FormError message={error} />
      <DialogFooter>
        <Button type="submit" variant="primary" disabled={busy}>
          PIN speichern
        </Button>
      </DialogFooter>
    </form>
  );
}

function ManageProfiles({ onResetSelf }: { onResetSelf: () => Promise<void> }) {
  const list = useQuery({
    queryKey: loginProfilesQueryKey,
    queryFn: ({ signal }) => fetchLoginProfiles(signal),
    retry: false,
  });
  const [slug, setSlug] = useState("");
  const sharedAccount = slug === rudolfSlug;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const { toast } = useToast();

  async function run(action: () => Promise<void>) {
    if (busy || !slug) return;
    setBusy(true);
    setError(undefined);
    try {
      await action();
    } catch (error) {
      setError(authMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const pin = String(new FormData(form).get("reset-pin"));
        void run(async () => {
          if (await resetPin(slug, pin)) {
            await onResetSelf();
            return;
          }
          form.reset();
          toast({
            title: sharedAccount
              ? "Gemeinsame PIN gesetzt"
              : "Neue Start-PIN gesetzt",
            variant: "success",
          });
        });
      }}
    >
      <Field htmlFor="managed-profile" label="Profil" required>
        <Select
          value={slug}
          onValueChange={(value) => {
            setSlug(value);
            setError(undefined);
          }}
          disabled={busy || !list.data}
        >
          <SelectTrigger id="managed-profile">
            <SelectValue placeholder="Profil auswählen" />
          </SelectTrigger>
          <SelectContent>
            {list.data?.map((profile) => (
              <SelectItem key={profile.slug} value={profile.slug}>
                {profile.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      {list.isError && (
        <Button onClick={() => void list.refetch()}>
          Profile erneut laden
        </Button>
      )}
      <PinInput
        id="reset-pin"
        label={sharedAccount ? "Neue gemeinsame PIN" : "Neue Start-PIN"}
        isNew
      />
      <FormError
        message={error ?? (list.isError ? authMessage(list.error) : undefined)}
      />
      <DialogFooter>
        <Button
          disabled={busy || !slug}
          onClick={() =>
            void run(async () => {
              await unlockProfile(slug);
              toast({ title: "Profilsperre aufgehoben", variant: "success" });
            })
          }
        >
          Sperre aufheben
        </Button>
        <Button type="submit" variant="danger" disabled={busy || !slug}>
          PIN zurücksetzen
        </Button>
      </DialogFooter>
    </form>
  );
}
