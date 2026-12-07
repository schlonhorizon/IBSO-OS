import { useQuery } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2, Layers } from "lucide-react";
import { useMemo } from "react";
import { Link, useNavigate, useRoutes } from "react-router";
import { modules as registeredModules, type WebModule } from "../modules";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  EmptyState,
  ErrorState,
  LoadingState,
  Panel,
  PanelHeader,
  PanelTitle,
  ToastProvider,
} from "../ui";
import { fetchPing } from "./api";
import { AccountMenu } from "./auth/account-menu";
import { SessionGate } from "./auth/gate";
import { collectRoutePaths, Shell } from "./shell";
import { ThemeProvider } from "./theme";
import { UiShowcase } from "./ui-showcase";

function Home() {
  const ping = useQuery({
    queryKey: ["ping"],
    queryFn: fetchPing,
    retry: false,
  });

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          INTERGALAKTISCHE BAUSTANDARD ORGANISATION
        </p>
        <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-6xl">
          IBSO-OS
        </h1>
        <p className="max-w-2xl text-base text-fg-dim">
          Betriebssystem-Shell, Design-Tokens und UI-Bausteine stehen bereit.
          Die einzelnen Module werden Schritt für Schritt eingehängt.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <Panel accent="orange">
          <PanelHeader>
            <PanelTitle>Systemstatus</PanelTitle>
            {ping.data?.status === "ok" ? (
              <Badge variant="valid" fixedWidth="compact">
                Bereit
              </Badge>
            ) : ping.isError ? (
              <Badge variant="withdrawn" fixedWidth="compact">
                Störung
              </Badge>
            ) : (
              <Badge variant="draft" fixedWidth="compact">
                Prüfung
              </Badge>
            )}
          </PanelHeader>

          {ping.isPending && (
            <LoadingState label="Serververbindung wird geprüft …" />
          )}

          {ping.isError && (
            <ErrorState
              title="Serververbindung fehlgeschlagen."
              message="Der lokale IBSO-Server antwortet derzeit nicht auf /api/ping."
              onRetry={() => void ping.refetch()}
            />
          )}

          {ping.data?.status === "ok" && (
            <output className="flex items-center gap-3 border-[length:var(--border-mid)] border-line bg-bg px-4 py-3 font-mono text-sm font-bold text-fg">
              <CheckCircle2
                className="h-5 w-5 shrink-0 text-success"
                strokeWidth={2.5}
                aria-hidden="true"
              />
              <span>Server verbunden.</span>
            </output>
          )}
        </Panel>

        <Card>
          <CardHeader>
            <div className="min-w-0">
              <CardTitle>Design-System</CardTitle>
              <CardDescription>
                Alle IBSO-Bausteine, Tokens und Zustände im Überblick.
              </CardDescription>
            </div>
            <Layers
              className="h-5 w-5 shrink-0 text-accent"
              strokeWidth={2.25}
              aria-hidden="true"
            />
          </CardHeader>
          <CardContent>
            <p className="text-sm text-fg-dim">
              Prüfe Knöpfe, Kacheln, Formulare, Dialoge, Toasts und das PIN-Pad
              direkt im Hell- und Dunkelmodus.
            </p>
          </CardContent>
          <CardFooter>
            <Button variant="primary" asChild>
              <Link to="/ui">
                Bausteine ansehen
                <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
              </Link>
            </Button>
          </CardFooter>
        </Card>
      </div>

      {registeredModules.length === 0 && (
        <EmptyState
          title="Noch keine Module eingehängt"
          description="Normen, Team und Tafeln werden über ihre Manifeste in der Shell registriert."
        />
      )}
    </div>
  );
}

function NotFound() {
  return (
    <ErrorState
      title="Aktenzeichen nicht gefunden · 404"
      message="Die angeforderte Ansicht existiert in dieser IBSO-OS-Instanz nicht."
      action={
        <>
          <Button variant="primary" asChild>
            <Link to="/">Zur Übersicht</Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link to="/ui">Design-System öffnen</Link>
          </Button>
        </>
      }
    />
  );
}

export interface AppProps {
  modules?: readonly WebModule[];
}

export function App({ modules = registeredModules }: AppProps) {
  const routes = useMemo(() => {
    const moduleRoutes = modules.flatMap((module) => module.routes);
    const hasRootRoute = moduleRoutes.some((route) => route.path === "/");
    return [
      ...(hasRootRoute ? [] : [{ path: "/", element: <Home /> }]),
      { path: "/ui", element: <UiShowcase /> },
      ...moduleRoutes,
      { path: "*", element: <NotFound /> },
    ];
  }, [modules]);

  const availableRoutes = useMemo(() => collectRoutePaths(routes), [routes]);
  const content = useRoutes(routes);
  const navigate = useNavigate();

  return (
    <ThemeProvider>
      <ToastProvider>
        <SessionGate>
          {({ profile, setProfile, signOut, signedOut }) => (
            <Shell
              modules={modules}
              availableRoutes={availableRoutes}
              accountControl={
                <AccountMenu
                  profile={profile}
                  onPinChanged={setProfile}
                  onSessionRevoked={signedOut}
                  onSwitch={signOut}
                  onLogout={async () => {
                    await signOut();
                    navigate("/", { replace: true });
                  }}
                />
              }
            >
              {content}
            </Shell>
          )}
        </SessionGate>
      </ToastProvider>
    </ThemeProvider>
  );
}
