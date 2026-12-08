import type { ContributedTafel, TafelDataSnapshot } from "@ibso/shared";
import { useQuery } from "@tanstack/react-query";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import {
  useRegisterTafelPreview,
  useTafelContributions,
} from "../../core/tafel-slot";
import { useOptionalToast } from "../../ui";
import { EMPTY_TAFEL_DATA, fetchTafelData } from "./api";
import { DEFAULT_AVAILABLE_ROUTES } from "./catalog";
import { TafelCustomPreview } from "./components/tafel-preview";

export const TAFELN_STORAGE_KEY = "ibso.tafeln";
export const TAFELN_VISIT_MODAL_KEY = "ibso.tafel.einblendung";
export const WIDE_VIEWPORT_QUERY =
  "(min-width: 1600px) and (min-height: 800px)";
export const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function readTafelnEnabled(
  storage?: Pick<Storage, "getItem"> | null,
): boolean {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    const raw = target?.getItem(TAFELN_STORAGE_KEY);
    return raw !== "off";
  } catch {
    return true;
  }
}

export function writeTafelnEnabled(
  enabled: boolean,
  storage?: Pick<Storage, "setItem"> | null,
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.localStorage
          : null;
    target?.setItem(TAFELN_STORAGE_KEY, enabled ? "on" : "off");
  } catch {
    // Speicher nicht verfügbar (z. B. privates Fenster).
  }
}

export function applyTafelnAttribute(
  enabled: boolean,
  root: HTMLElement | null = typeof document !== "undefined"
    ? document.documentElement
    : null,
): void {
  root?.setAttribute("data-tafeln", enabled ? "on" : "off");
}

export function readVisitModalSeen(
  storage?: Pick<Storage, "getItem"> | null,
): boolean {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.sessionStorage
          : null;
    return target?.getItem(TAFELN_VISIT_MODAL_KEY) === "1";
  } catch {
    return false;
  }
}

export function markVisitModalSeen(
  storage?: Pick<Storage, "setItem"> | null,
): void {
  try {
    const target =
      storage !== undefined
        ? storage
        : typeof window !== "undefined"
          ? window.sessionStorage
          : null;
    target?.setItem(TAFELN_VISIT_MODAL_KEY, "1");
  } catch {
    // Speicher nicht verfügbar.
  }
}

function useMediaMatch(query: string, defaultValue: boolean): boolean {
  const [matches, setMatches] = useState<boolean>(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return defaultValue;
    }
    return window.matchMedia(query).matches;
  });

  useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const media = window.matchMedia(query);
    setMatches(media.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setMatches(event.matches);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);

  return matches;
}

export interface TafelnContextValue {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  toggleEnabled: () => void;
  isWide: boolean;
  reducedMotion: boolean;
  data: TafelDataSnapshot;
  contributions: readonly ContributedTafel[];
  availableRoutes: ReadonlySet<string>;
  copyBlueprint: (text: string) => Promise<void>;
}

const TafelnContext = createContext<TafelnContextValue | null>(null);

export interface TafelnProviderProps {
  children: ReactNode;
  availableRoutes?: ReadonlySet<string>;
  initialEnabled?: boolean;
  initialData?: TafelDataSnapshot;
  initialContributions?: readonly ContributedTafel[];
}

export function TafelnProvider({
  children,
  availableRoutes,
  initialEnabled,
  initialData,
  initialContributions,
}: TafelnProviderProps) {
  const [enabled, setEnabledState] = useState<boolean>(
    () => initialEnabled ?? readTafelnEnabled(),
  );
  const isWide = useMediaMatch(WIDE_VIEWPORT_QUERY, false);
  const reducedMotion = useMediaMatch(REDUCED_MOTION_QUERY, false);
  const toastCtx = useOptionalToast();
  const slotContributions = useTafelContributions();

  useRegisterTafelPreview(TafelCustomPreview);

  useEffect(() => {
    applyTafelnAttribute(enabled);
  }, [enabled]);

  const dataQuery = useQuery({
    queryKey: ["tafeln", "data"],
    queryFn: () => fetchTafelData(),
    staleTime: 60_000,
    retry: false,
    enabled: enabled && initialData === undefined,
  });

  const data = initialData ?? dataQuery.data ?? EMPTY_TAFEL_DATA;

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    writeTafelnEnabled(next);
    applyTafelnAttribute(next);
  }, []);

  const toggleEnabled = useCallback(() => {
    setEnabledState((current) => {
      const next = !current;
      writeTafelnEnabled(next);
      applyTafelnAttribute(next);
      return next;
    });
  }, []);

  const copyBlueprint = useCallback(
    async (text: string) => {
      try {
        if (
          typeof navigator !== "undefined" &&
          navigator.clipboard?.writeText
        ) {
          await navigator.clipboard.writeText(text);
          toastCtx?.toast({
            title: "Bauplanname kopiert",
            description: `„${text}“ in die Zwischenablage kopiert.`,
            variant: "success",
          });
          return;
        }
        throw new Error("Zwischenablage nicht verfügbar");
      } catch {
        toastCtx?.toast({
          title: "Kopieren nicht möglich",
          description: text,
          variant: "danger",
        });
      }
    },
    [toastCtx],
  );

  const resolvedAvailableRoutes = availableRoutes ?? DEFAULT_AVAILABLE_ROUTES;
  const contributions = initialContributions ?? slotContributions;

  const value = useMemo<TafelnContextValue>(
    () => ({
      enabled,
      setEnabled,
      toggleEnabled,
      isWide,
      reducedMotion,
      data,
      contributions,
      availableRoutes: resolvedAvailableRoutes,
      copyBlueprint,
    }),
    [
      enabled,
      setEnabled,
      toggleEnabled,
      isWide,
      reducedMotion,
      data,
      contributions,
      resolvedAvailableRoutes,
      copyBlueprint,
    ],
  );

  return (
    <TafelnContext.Provider value={value}>{children}</TafelnContext.Provider>
  );
}

export function useTafeln(): TafelnContextValue {
  const context = useContext(TafelnContext);
  if (!context) {
    throw new Error(
      "useTafeln muss innerhalb von TafelnProvider verwendet werden.",
    );
  }
  return context;
}

export function useOptionalTafeln(): TafelnContextValue | null {
  return useContext(TafelnContext);
}
