// @vitest-environment jsdom
import { gameData } from "@ibso/shared/gamedata";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { sinkSummary, TOTALS } from "./derive";
import { makeSave } from "./fixture";
import { OverviewTab } from "./overview-tab";
import { SaveDetails } from "./save-details";
import { buildTimeline } from "./timeline";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const hosts: HTMLElement[] = [];
const roots: Root[] = [];
function render(element: React.ReactElement) {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => root.render(element));
  return host;
}
afterEach(() => {
  for (const root of roots.splice(0)) act(() => root.unmount());
  for (const host of hosts.splice(0)) host.remove();
});

const allIds = (kinds: string[]) =>
  Object.entries(gameData.schematics)
    .filter(([, schematic]) => kinds.includes(schematic.kind))
    .map(([id]) => id);

function saveWithMilestones(ids: string[]) {
  const base = makeSave(1);
  return makeSave(1, {
    snapshot: { ...base.snapshot, hubMilestones: ids },
  });
}

describe("Sink-Punkte gesamt", () => {
  it("summiert beide Zähler exakt (Fixture 13.567.382 + 147.000)", () => {
    const sink = sinkSummary(["13567382", "147000"]);
    expect(sink.total).toBe(13714382n);
    expect(sink.parts).toBe(13567382n);
    expect(sink.alienDna).toBe(147000n);
  });

  it("rundet auch jenseits von 2^53 nicht", () => {
    expect(sinkSummary(["9007199254740993", "2"]).total).toBe(
      9007199254740995n,
    );
  });

  it("zeigt in der Übersicht eine Gesamtzahl mit Aufteilung, ohne Kanäle und Stufen", () => {
    const text = render(<OverviewTab save={makeSave(1)} />).textContent ?? "";
    expect(text).toContain("Sink-Punkte gesamt");
    expect(text).toContain("13.714.382");
    expect(text).toContain("Teile: 13.567.382 · Alien-DNA: 147.000");
    expect(text).not.toMatch(/Kanal|Sink-Stufe|Hunderterstufe/);
  });

  it("zeigt in den Details Gesamtzahl und Teile", () => {
    const text = render(<SaveDetails save={makeSave(1)} />).textContent ?? "";
    expect(text).toContain("Sink-Punkte gesamt");
    expect(text).toContain("13.714.382");
    expect(text).toContain("13.567.382");
    expect(text).toContain("147.000");
    expect(text).not.toMatch(/Kanal|Stufe 114/);
  });

  it("nutzt im Zeitverlauf dieselbe Summe", () => {
    const { points } = buildTimeline([makeSave(1)]);
    expect(points[0]?.sink).toBe(13714382);
  });
});

describe("HUB-Meilensteine", () => {
  it("zählt Tutorials und Meilensteine: 6 + 42 = 48", () => {
    expect(allIds(["tutorial"])).toHaveLength(6);
    expect(allIds(["milestone"])).toHaveLength(42);
    expect(TOTALS.milestones).toBe(48);
  });

  it("zeigt mit allen 48 Einträgen 48/48 in Übersicht und Zeitverlauf", () => {
    const save = saveWithMilestones(allIds(["tutorial", "milestone"]));
    const host = render(<OverviewTab save={save} />);
    const tile = [...host.querySelectorAll("[aria-label]")].find((el) =>
      el.getAttribute("aria-label")?.startsWith("HUB-Meilensteine"),
    );
    expect(tile?.getAttribute("aria-label")).toBe(
      "HUB-Meilensteine: 48 von 48",
    );
    expect(buildTimeline([save]).points[0]?.milestones).toBe(48);
  });

  it("geht nie über das Maximum", () => {
    const ids = [...allIds(["tutorial", "milestone"]), "Schematic_Extra_C"];
    const save = saveWithMilestones(ids);
    expect(buildTimeline([save]).points[0]?.milestones).toBe(48);
    const host = render(<OverviewTab save={save} />);
    expect(host.innerHTML).not.toContain("49 von 48");
  });
});
