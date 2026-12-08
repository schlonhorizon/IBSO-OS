import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface ProfileTabContext {
  slug: string;
  memberName: string;
  isFun: boolean;
}

export interface ProfileTabContribution {
  /** Eindeutige Reiter-ID und URL-Anker (ohne #), z. B. "normen", "muenzkonto". */
  id: string;
  /** Sichtbare Beschriftung des Reiters. */
  label: string;
  /** Sortierreihenfolge (aufsteigend). */
  order: number;
  /** Rendert den Inhalt des Reiters für das aktive Profil. */
  render: (context: ProfileTabContext) => ReactNode;
}

interface ProfileTabsContextValue {
  tabs: readonly ProfileTabContribution[];
  setTabs: (
    sourceId: string,
    entries: readonly ProfileTabContribution[],
  ) => void;
  removeTabs: (sourceId: string) => void;
}

const ProfileTabsContext = createContext<ProfileTabsContextValue | null>(null);

export function ProfileTabsProvider({ children }: { children: ReactNode }) {
  const [bySource, setBySource] = useState<
    ReadonlyMap<string, readonly ProfileTabContribution[]>
  >(() => new Map());

  const setTabs = useCallback(
    (sourceId: string, entries: readonly ProfileTabContribution[]) => {
      setBySource((prev) => {
        if (prev.get(sourceId) === entries) {
          return prev;
        }
        const next = new Map(prev);
        next.set(sourceId, entries);
        return next;
      });
    },
    [],
  );

  const removeTabs = useCallback((sourceId: string) => {
    setBySource((prev) => {
      if (!prev.has(sourceId)) {
        return prev;
      }
      const next = new Map(prev);
      next.delete(sourceId);
      return next;
    });
  }, []);

  const tabs = useMemo<readonly ProfileTabContribution[]>(() => {
    const merged: ProfileTabContribution[] = [];
    for (const list of bySource.values()) {
      for (const entry of list) {
        merged.push(entry);
      }
    }
    return merged.sort((a, b) => a.order - b.order);
  }, [bySource]);

  const value = useMemo<ProfileTabsContextValue>(
    () => ({ tabs, setTabs, removeTabs }),
    [tabs, setTabs, removeTabs],
  );

  return (
    <ProfileTabsContext.Provider value={value}>
      {children}
    </ProfileTabsContext.Provider>
  );
}

const EMPTY_TABS: readonly ProfileTabContribution[] = [];

export function useProfileTabs(): readonly ProfileTabContribution[] {
  const ctx = useContext(ProfileTabsContext);
  return ctx ? ctx.tabs : EMPTY_TABS;
}

export function useRegisterProfileTabs(
  sourceId: string,
  entries: readonly ProfileTabContribution[],
): void {
  const ctx = useContext(ProfileTabsContext);
  const setTabs = ctx?.setTabs;
  const removeTabs = ctx?.removeTabs;

  useEffect(() => {
    if (!setTabs) return;
    setTabs(sourceId, entries);
  }, [setTabs, sourceId, entries]);

  useEffect(() => {
    if (!removeTabs) return;
    return () => {
      removeTabs(sourceId);
    };
  }, [removeTabs, sourceId]);
}
