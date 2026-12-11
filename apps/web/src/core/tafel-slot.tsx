import type {
  ContributedInfoTafel,
  ContributedTafel,
  TafelDesign,
  TafelFormat,
} from "@ibso/shared";
import {
  type ComponentType,
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export interface TafelCustomPreviewProps {
  kind?: "custom";
  format: TafelFormat;
  text: string;
  buyerName: string;
  design: TafelDesign;
}

/** Vorschau einer Daten-Tafel „info“ (z. B. beim Einstellen im eigenen Modul). */
export interface TafelInfoPreviewProps {
  kind: "info";
  info: ContributedInfoTafel;
}

export type TafelPreviewProps = TafelCustomPreviewProps | TafelInfoPreviewProps;

interface TafelSlotContextValue {
  contributions: readonly ContributedTafel[];
  setContributions: (
    sourceId: string,
    entries: readonly ContributedTafel[],
  ) => void;
  removeContributions: (sourceId: string) => void;
  PreviewRenderer: ComponentType<TafelPreviewProps> | null;
  setPreviewRenderer: (
    renderer: ComponentType<TafelPreviewProps> | null,
  ) => void;
}

const TafelSlotContext = createContext<TafelSlotContextValue | null>(null);

export function TafelSlotProvider({ children }: { children: ReactNode }) {
  const [bySource, setBySource] = useState<
    ReadonlyMap<string, readonly ContributedTafel[]>
  >(() => new Map());
  const [previewRenderer, setPreviewRendererState] =
    useState<ComponentType<TafelPreviewProps> | null>(null);

  const setContributions = useCallback(
    (sourceId: string, entries: readonly ContributedTafel[]) => {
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

  const removeContributions = useCallback((sourceId: string) => {
    setBySource((prev) => {
      if (!prev.has(sourceId)) {
        return prev;
      }
      const next = new Map(prev);
      next.delete(sourceId);
      return next;
    });
  }, []);

  const setPreviewRenderer = useCallback(
    (renderer: ComponentType<TafelPreviewProps> | null) => {
      setPreviewRendererState(() => renderer);
    },
    [],
  );

  const contributions = useMemo<readonly ContributedTafel[]>(() => {
    const merged: ContributedTafel[] = [];
    for (const list of bySource.values()) {
      for (const entry of list) {
        merged.push(entry);
      }
    }
    return merged;
  }, [bySource]);

  const value = useMemo<TafelSlotContextValue>(
    () => ({
      contributions,
      setContributions,
      removeContributions,
      PreviewRenderer: previewRenderer,
      setPreviewRenderer,
    }),
    [
      contributions,
      setContributions,
      removeContributions,
      previewRenderer,
      setPreviewRenderer,
    ],
  );

  return (
    <TafelSlotContext.Provider value={value}>
      {children}
    </TafelSlotContext.Provider>
  );
}

const EMPTY_CONTRIBUTIONS: readonly ContributedTafel[] = [];

export function useTafelContributions(): readonly ContributedTafel[] {
  const ctx = useContext(TafelSlotContext);
  return ctx ? ctx.contributions : EMPTY_CONTRIBUTIONS;
}

export function useRegisterTafelContributions(
  sourceId: string,
  entries: readonly ContributedTafel[],
): void {
  const ctx = useContext(TafelSlotContext);
  const setContributions = ctx?.setContributions;
  const removeContributions = ctx?.removeContributions;

  useEffect(() => {
    if (!setContributions) return;
    setContributions(sourceId, entries);
  }, [setContributions, sourceId, entries]);

  useEffect(() => {
    if (!removeContributions) return;
    return () => {
      removeContributions(sourceId);
    };
  }, [removeContributions, sourceId]);
}

export function useRegisterTafelPreview(
  renderer: ComponentType<TafelPreviewProps>,
): void {
  const ctx = useContext(TafelSlotContext);
  const setPreviewRenderer = ctx?.setPreviewRenderer;

  useEffect(() => {
    if (!setPreviewRenderer) return;
    setPreviewRenderer(renderer);
    return () => {
      setPreviewRenderer(null);
    };
  }, [setPreviewRenderer, renderer]);
}

export function TafelPreview(props: TafelPreviewProps) {
  const ctx = useContext(TafelSlotContext);
  const Renderer = ctx?.PreviewRenderer ?? null;
  if (Renderer) {
    return <Renderer {...props} />;
  }
  if (props.kind === "info") {
    return (
      <div
        className="tafel-world"
        data-tafel-preview=""
        data-tafel-kind="info"
        data-tafel-format={props.info.format}
      >
        <div className="border-[length:var(--border)] border-strong bg-surface p-4 text-fg">
          <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
            {props.info.kicker ?? "Info"} · Format{" "}
            {props.info.format.toUpperCase()}
          </p>
          <p className="mt-2 wrap-anywhere text-base font-extrabold">
            {props.info.title}
          </p>
          {props.info.text && (
            <p className="mt-1 wrap-anywhere text-sm">{props.info.text}</p>
          )}
        </div>
      </div>
    );
  }
  const previewText = props.text.trim() || "Dein Tafeltext …";
  return (
    <div
      className="tafel-world"
      data-tafel-preview=""
      data-tafel-format={props.format}
      data-tafel-color={props.design.color}
      data-tafel-pattern={props.design.pattern}
      data-tafel-icon={props.design.icon}
    >
      <div className="border-[length:var(--border)] border-strong bg-surface p-4 text-fg">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-fg-dim">
          {props.buyerName} · Format {props.format.toUpperCase()}
        </p>
        <p className="mt-2 wrap-anywhere text-base font-extrabold">
          {previewText}
        </p>
      </div>
    </div>
  );
}
