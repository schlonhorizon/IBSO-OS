import {
  defaultSkinId,
  type LoginProfile,
  rudolfSlug,
  type SessionProfile,
  skinProducts,
} from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Moon, Sun } from "lucide-react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  Avatar,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  PinPad,
  type PinPadStatus,
} from "../../ui";
import {
  AuthError,
  authMessage,
  fetchLoginProfiles,
  login,
  updatePin,
} from "../api";
import { useTheme } from "../theme";
import { WinterSkinSnow } from "./winter-skin-snow";

export const loginProfilesQueryKey = ["login-profiles"];
const lastProfileKey = "ibso.last-profile";

function readLastProfile() {
  try {
    return window.localStorage.getItem(lastProfileKey);
  } catch {
    return null;
  }
}

function rememberProfile(slug: string) {
  try {
    window.localStorage.setItem(lastProfileKey, slug);
  } catch {
    /* Optional browser preference. */
  }
}

export function AccessFrame({
  title,
  skin = defaultSkinId,
  children,
}: {
  title: string;
  skin?: string;
  children: ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  return (
    <main
      data-skin={skin}
      className="auth-skin-frame mx-auto flex min-h-dvh w-full max-w-[var(--auth-width)] flex-col justify-center gap-6 px-4 py-6 sm:px-6 sm:py-8"
    >
      {skin === "winterdienst" && <WinterSkinSnow key={theme} />}
      <header className="skin-titlebar grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-3 border-b-[length:var(--border)] border-neon pb-4">
        <div className="flex items-center gap-2 font-mono text-sm font-bold text-[color:var(--skin-title-ink,var(--text-dim))]">
          <span className="bg-orange px-2 py-1 font-sans font-black font-wider text-on-orange">
            IBSO
          </span>
          <span>OS</span>
        </div>
        <Button
          size="icon"
          variant="ghost"
          onClick={toggleTheme}
          aria-label={
            theme === "dark"
              ? "Zum hellen Modus wechseln"
              : "Zum dunklen Modus wechseln"
          }
        >
          {theme === "dark" ? (
            <Sun className="size-5" aria-hidden="true" />
          ) : (
            <Moon className="size-5" aria-hidden="true" />
          )}
        </Button>
        <h1 className="col-span-2 wrap-anywhere font-black font-wider text-3xl uppercase leading-none sm:text-5xl">
          {title}
        </h1>
      </header>
      {children}
    </main>
  );
}

export function LoginScreen({
  onLogin,
}: {
  onLogin: (profile: SessionProfile) => void;
}) {
  const list = useQuery({
    queryKey: loginProfilesQueryKey,
    queryFn: ({ signal }) => fetchLoginProfiles(signal),
    retry: false,
  });
  const [selectedSlug, setSelectedSlug] = useState(readLastProfile);
  const [busy, setBusy] = useState(false);
  const pinPanel = useRef<HTMLElement>(null);
  const active =
    list.data?.find((profile) => profile.slug === selectedSlug) ??
    list.data?.[0];

  return (
    <AccessFrame title="Anmeldung" skin={active?.skin}>
      {list.isPending && (
        <LoadingState label="Anmeldeprofile werden geladen …" />
      )}
      {list.isError && (
        <ErrorState
          title="Anmeldeprofile fehlen"
          message={authMessage(list.error)}
          onRetry={() => void list.refetch()}
        />
      )}
      {list.isSuccess &&
        (!active ? (
          <EmptyState
            title="Keine Anmeldeprofile"
            description="Die Verwaltung kann Anmeldeprofile einrichten."
          />
        ) : (
          <div className="grid items-start gap-6 md:grid-cols-[var(--auth-side-width)_minmax(0,1fr)] md:gap-8">
            <section
              aria-labelledby="profile-heading"
              className="auth-profile-picker min-w-0 space-y-3"
            >
              <h2
                id="profile-heading"
                className="auth-profile-title font-mono text-xs font-bold uppercase tracking-widest text-[color:var(--skin-profile-ink,var(--text-dim))]"
              >
                Profil auswählen
              </h2>
              <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
                {list.data.map((profile) => {
                  const selected = profile.slug === active.slug;
                  return (
                    <Button
                      key={profile.slug}
                      aria-pressed={selected}
                      disabled={busy}
                      onClick={() => {
                        setSelectedSlug(profile.slug);
                        if (selected)
                          pinPanel.current?.focus({ preventScroll: true });
                      }}
                      className="min-w-0 justify-start gap-2 px-2 py-2 text-left aria-pressed:border-accent aria-pressed:bg-hover md:px-4"
                    >
                      <Avatar
                        src={profile.photo}
                        alt=""
                        fallback={profile.name.slice(0, 2)}
                        size="sm"
                        className="md:size-11"
                        highlight={selected}
                      />
                      <span className="min-w-0 wrap-anywhere">
                        {profile.name}
                        {profile.slug === rudolfSlug && (
                          <span className="block font-medium normal-case tracking-normal text-fg-dim">
                            Gemeinschaftskonto
                          </span>
                        )}
                      </span>
                      {selected && (
                        <ArrowRight
                          className="ml-auto hidden size-4 text-accent md:block"
                          aria-hidden="true"
                        />
                      )}
                    </Button>
                  );
                })}
              </div>
            </section>
            <LoginPin
              key={active.slug}
              panel={pinPanel}
              profile={active}
              onLogin={onLogin}
              onBusyChange={setBusy}
            />
          </div>
        ))}
    </AccessFrame>
  );
}

function LoginPin({
  panel,
  profile,
  onLogin,
  onBusyChange,
}: {
  panel: RefObject<HTMLElement | null>;
  profile: LoginProfile;
  onLogin: (profile: SessionProfile) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [pin, setPin] = useState("");
  const [status, setStatus] = useState<PinPadStatus>("idle");
  const [message, setMessage] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [lockedUntil, setLockedUntil] = useState<string>();
  const sending = useRef(false);
  const transition = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(transition.current), []);

  useEffect(() => {
    if (!lockedUntil) return;
    const timer = setTimeout(
      () => {
        setStatus("idle");
        setMessage(undefined);
        setLockedUntil(undefined);
      },
      Math.max(0, Date.parse(lockedUntil) - Date.now()),
    );
    return () => clearTimeout(timer);
  }, [lockedUntil]);

  async function submit(candidate: string) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusyChange(true);
    try {
      const signedIn = await login(profile.slug, candidate);
      rememberProfile(signedIn.slug);
      setStatus("success");
      setMessage(undefined);
      const duration = getComputedStyle(
        document.documentElement,
      ).getPropertyValue("--auth-signal-duration-ms");
      transition.current = setTimeout(
        () => onLogin(signedIn),
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 0
          : Number.parseFloat(duration) || 600,
      );
    } catch (error) {
      setPin("");
      if (
        error instanceof AuthError &&
        error.status === 423 &&
        error.lockedUntil
      ) {
        setStatus("locked");
        setLockedUntil(error.lockedUntil);
        const time = new Intl.DateTimeFormat("de-DE", {
          timeStyle: "medium",
        }).format(new Date(error.lockedUntil));
        setMessage(`Gesperrt bis ${time} Uhr`);
      } else {
        setStatus("error");
        setMessage(authMessage(error));
      }
      sending.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  return (
    <div
      data-skin={profile.skin}
      className="w-full min-w-0 max-w-[var(--pinpad-width)] justify-self-center md:justify-self-end"
    >
      <PinPad
        autoFocus
        inheritTheme={skinProducts.some(({ id }) => id === profile.skin)}
        ref={panel}
        label={`PIN für ${profile.name}`}
        value={pin}
        onChange={(next) => {
          setPin(next);
          setStatus("idle");
          setMessage(undefined);
        }}
        onComplete={(candidate) => void submit(candidate)}
        status={status}
        disabled={busy}
        statusMessage={
          busy && status === "idle" ? "PIN wird geprüft …" : message
        }
      />
    </div>
  );
}

export function InitialPin({
  profile,
  onChanged,
  onLogout,
}: {
  profile: SessionProfile;
  onChanged: (profile: SessionProfile) => void;
  onLogout: () => Promise<void>;
}) {
  const [first, setFirst] = useState<string>();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(candidate: string) {
    setPin("");
    if (!first) {
      setFirst(candidate);
      return;
    }
    if (first !== candidate) {
      setError("Die PINs stimmen nicht überein.");
      return;
    }
    setBusy(true);
    try {
      onChanged(await updatePin(candidate));
    } catch (error) {
      setFirst(undefined);
      setError(authMessage(error));
      setBusy(false);
    }
  }

  return (
    <AccessFrame title="Eigene PIN festlegen">
      <div className="grid items-start gap-6 md:grid-cols-[var(--auth-side-width)_minmax(0,1fr)] md:gap-8">
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Avatar
              src={profile.photo}
              alt=""
              fallback={profile.name.slice(0, 2)}
            />
            <p className="font-bold">{profile.name}</p>
          </div>
          <p className="text-fg-dim">
            Die Start-PIN gilt nur für die erste Anmeldung. Wähle jetzt eine
            eigene 4-stellige PIN.
          </p>
          <div className="flex flex-wrap gap-2">
            {first && (
              <Button
                disabled={busy}
                onClick={() => {
                  setFirst(undefined);
                  setPin("");
                  setError(undefined);
                }}
              >
                PIN neu wählen
              </Button>
            )}
            <Button
              disabled={busy}
              variant="ghost"
              onClick={async () => {
                setBusy(true);
                try {
                  await onLogout();
                } catch (error) {
                  setError(authMessage(error));
                  setBusy(false);
                }
              }}
            >
              Abmelden
            </Button>
          </div>
        </div>
        <PinPad
          key={first ? "confirm" : "new"}
          autoFocus
          className="justify-self-center md:justify-self-end"
          label={first ? "Eigene PIN bestätigen" : "Neue PIN eingeben"}
          value={pin}
          onChange={(next) => {
            setPin(next);
            setError(undefined);
          }}
          onComplete={(candidate) => void submit(candidate)}
          status={error ? "error" : "idle"}
          disabled={busy}
          statusMessage={error ?? (busy ? "Bitte warten …" : undefined)}
        />
      </div>
    </AccessFrame>
  );
}
