import type { SessionProfile } from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import { ErrorState, LoadingState } from "../../ui";
import { authMessage, fetchSession, logout } from "../api";
import { Boot } from "./boot";
import { AccessFrame, InitialPin, LoginScreen } from "./screens";

const bootStorageKey = "ibso.booted";
export const sessionQueryKey = ["session"];

function hasBooted() {
  if (typeof window === "undefined") return true;
  try {
    return window.sessionStorage.getItem(bootStorageKey) === "1";
  } catch {
    return false;
  }
}

export function SessionGate({
  children,
}: {
  children: (props: {
    profile: SessionProfile;
    signedOut: () => Promise<void>;
    signOut: () => Promise<void>;
    setProfile: (profile: SessionProfile) => void;
  }) => ReactNode;
}) {
  const [booted, setBooted] = useState(hasBooted);
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: sessionQueryKey,
    queryFn: ({ signal }) => fetchSession(signal),
    enabled: booted,
    retry: false,
    refetchInterval: 60_000,
  });

  function finishBoot() {
    setBooted(true);
    try {
      window.sessionStorage.setItem(bootStorageKey, "1");
    } catch {
      /* Optional browser preference. */
    }
  }

  function setProfile(profile: SessionProfile) {
    queryClient.setQueryData(sessionQueryKey, profile);
  }

  async function signedOut() {
    await queryClient.cancelQueries();
    queryClient.setQueryData(sessionQueryKey, null);
    queryClient.removeQueries({
      predicate: (query) => query.queryKey[0] !== sessionQueryKey[0],
    });
  }

  async function signOut() {
    await logout();
    await signedOut();
  }

  if (!booted) return <Boot onFinish={finishBoot} />;
  if (session.isPending)
    return (
      <AccessFrame title="Anmeldung">
        <LoadingState label="Sitzung wird geprüft …" />
      </AccessFrame>
    );
  if (session.isError && !session.data) {
    return (
      <AccessFrame title="Anmeldung">
        <ErrorState
          title="Sitzung konnte nicht geprüft werden"
          message={authMessage(session.error)}
          onRetry={() => void session.refetch()}
        />
      </AccessFrame>
    );
  }
  if (!session.data) return <LoginScreen onLogin={setProfile} />;
  if (session.data.pinMustChange)
    return (
      <InitialPin
        profile={session.data}
        onChanged={setProfile}
        onLogout={signOut}
      />
    );
  return children({ profile: session.data, setProfile, signedOut, signOut });
}
