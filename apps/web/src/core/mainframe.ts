import type { Ping } from "@ibso/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchPing } from "./api";

export const MAINFRAME_NODE = "IBSO-01";
export const MAINFRAME_POLL_MS = 30_000;
export const MAINFRAME_LONGEST_STATUS = `MAINFRAME ${MAINFRAME_NODE} · VERBINDUNG GETRENNT`;

export type MainframeState =
  | { status: "checking" }
  | { status: "connected"; latencyMs: number }
  | { status: "disconnected" };

function defaultNow(): number {
  return typeof performance !== "undefined" ? performance.now() : Date.now();
}

export function shouldPollMainframe(
  visibilityState: DocumentVisibilityState | undefined,
): boolean {
  return visibilityState !== "hidden";
}

export async function measureMainframePing(
  pingFn: () => Promise<Ping> = fetchPing,
  now: () => number = defaultNow,
): Promise<MainframeState> {
  const startedAt = now();
  try {
    const result = await pingFn();
    if (result.status !== "ok") {
      return { status: "disconnected" };
    }
    const elapsed = Math.max(1, Math.round(now() - startedAt));
    return { status: "connected", latencyMs: elapsed };
  } catch {
    return { status: "disconnected" };
  }
}

export function formatMainframeDetail(state: MainframeState): string {
  switch (state.status) {
    case "checking":
      return "PRÜFUNG …";
    case "connected":
      return `VERBUNDEN · ${state.latencyMs} ms`;
    case "disconnected":
      return "VERBINDUNG GETRENNT";
  }
}

export function formatMainframeStatus(state: MainframeState): string {
  return `MAINFRAME ${MAINFRAME_NODE} · ${formatMainframeDetail(state)}`;
}

export function useMainframeStatus(
  pingFn: () => Promise<Ping> = fetchPing,
  intervalMs: number = MAINFRAME_POLL_MS,
  enabled: boolean = true,
) {
  const [state, setState] = useState<MainframeState>({ status: "checking" });
  const lastCheckedAt = useRef<number>(0);
  const inFlight = useRef<boolean>(false);

  const check = useCallback(async () => {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    try {
      const next = await measureMainframePing(pingFn);
      lastCheckedAt.current = Date.now();
      setState(next);
    } finally {
      inFlight.current = false;
    }
  }, [pingFn]);

  useEffect(() => {
    if (!enabled || typeof document === "undefined") {
      return;
    }

    if (shouldPollMainframe(document.visibilityState)) {
      void check();
    }

    const timer = window.setInterval(() => {
      if (shouldPollMainframe(document.visibilityState)) {
        void check();
      }
    }, intervalMs);

    const onVisibilityChange = () => {
      if (
        shouldPollMainframe(document.visibilityState) &&
        Date.now() - lastCheckedAt.current >= intervalMs
      ) {
        void check();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [check, enabled, intervalMs]);

  return { state, refresh: check };
}
