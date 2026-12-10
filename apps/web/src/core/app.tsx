import { useMemo } from "react";
import { Link, useNavigate, useRoutes } from "react-router";
import { modules as registeredModules, type WebModule } from "../modules";
import { Button, ErrorState, ToastProvider } from "../ui";
import { AccountMenu } from "./auth/account-menu";
import { SessionGate } from "./auth/gate";
import { Hub } from "./hub";
import { collectRoutePaths, Shell } from "./shell";
import { ThemeProvider } from "./theme";
import { UiShowcase } from "./ui-showcase";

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
    return [
      { path: "/", element: <Hub modules={modules} /> },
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
