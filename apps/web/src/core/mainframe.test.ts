import { describe, expect, it } from "vitest";
import {
  formatMainframeStatus,
  measureMainframePing,
  shouldPollMainframe,
} from "./mainframe";

describe("Mainframe-Anzeige", () => {
  it("misst die Antwortzeit von /api/ping in Millisekunden", async () => {
    let tick = 100;
    const result = await measureMainframePing(
      async () => {
        tick = 123.4;
        return { status: "ok" };
      },
      () => tick,
    );

    expect(result).toEqual({ status: "connected", latencyMs: 23 });
    expect(formatMainframeStatus(result)).toBe(
      "MAINFRAME IBSO-01 · VERBUNDEN · 23 ms",
    );
  });

  it("meldet mindestens 1 ms bei sehr schneller Antwort", async () => {
    const result = await measureMainframePing(
      async () => ({ status: "ok" }),
      () => 50,
    );

    expect(result).toEqual({ status: "connected", latencyMs: 1 });
  });

  it("meldet VERBINDUNG GETRENNT bei Netzwerk- oder Serverfehler", async () => {
    const result = await measureMainframePing(async () => {
      throw new Error("Offline");
    });

    expect(result).toEqual({ status: "disconnected" });
    expect(formatMainframeStatus(result)).toBe(
      "MAINFRAME IBSO-01 · VERBINDUNG GETRENNT",
    );
  });

  it("fragt nur bei sichtbarem Tab ab", () => {
    expect(shouldPollMainframe("visible")).toBe(true);
    expect(shouldPollMainframe("hidden")).toBe(false);
    expect(shouldPollMainframe(undefined)).toBe(true);
  });

  it("formatiert den Prüfungszustand", () => {
    expect(formatMainframeStatus({ status: "checking" })).toBe(
      "MAINFRAME IBSO-01 · PRÜFUNG …",
    );
  });
});
