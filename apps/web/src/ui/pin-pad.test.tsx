// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PinPad } from "./pin-pad";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

function digits() {
  return [...container.querySelectorAll<HTMLElement>(".pinpad-digit")];
}

function litSegments(digit: HTMLElement) {
  return [
    ...digit.querySelectorAll<SVGPathElement>(
      '.pinpad-lit path[data-on="true"]',
    ),
  ]
    .map((path) => path.dataset.segment)
    .join("");
}

function press(name: string) {
  const button = container.querySelector<HTMLButtonElement>(
    `button[aria-label="${name}"]`,
  );
  act(() => button?.click());
}

beforeEach(() => {
  vi.useFakeTimers();
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("PinPad Siebensegment-Anzeige", () => {
  it("zeigt leere Stellen als Geister-8 ohne leuchtende Segmente", () => {
    act(() => root.render(<PinPad />));
    expect(digits()).toHaveLength(4);
    for (const digit of digits()) {
      expect(digit.dataset.state).toBe("empty");
      expect(digit.querySelectorAll(".pinpad-ghost path")).toHaveLength(7);
      expect(litSegments(digit)).toBe("");
    }
    expect(digits()[0]?.dataset.next).toBe("true");
  });

  it("lässt eine getippte Ziffer kurz leuchten und zeigt dann den Mittelstrich", () => {
    act(() => root.render(<PinPad />));
    press("Ziffer 2");
    const [first, second] = digits();
    expect(first?.dataset.state).toBe("digit");
    expect(litSegments(first as HTMLElement)).toBe("abdeg");
    expect(second?.dataset.next).toBe("true");

    act(() => vi.advanceTimersByTime(600));
    expect(first?.dataset.state).toBe("masked");
    expect(litSegments(first as HTMLElement)).toBe("g");
  });

  it("verdeckt die vorige Ziffer sofort, sobald die nächste getippt wird", () => {
    act(() => root.render(<PinPad />));
    press("Ziffer 7");
    press("Ziffer 0");
    const [first, second] = digits();
    expect(first?.dataset.state).toBe("masked");
    expect(second?.dataset.state).toBe("digit");
    expect(litSegments(second as HTMLElement)).toBe("abcdef");

    press("Letzte Ziffer löschen");
    expect(digits()[1]?.dataset.state).toBe("empty");
    expect(digits()[0]?.dataset.state).toBe("masked");
  });

  it("zeigt vorbelegte Stellen ohne Aufleuchten als Mittelstrich", () => {
    act(() => root.render(<PinPad defaultValue="42" />));
    expect(digits().map((digit) => digit.dataset.state)).toEqual([
      "masked",
      "masked",
      "empty",
      "empty",
    ]);
  });

  it("maskiert alle Stellen sofort bei status='success'", () => {
    act(() => root.render(<PinPad value="123" status="idle" />));
    act(() => root.render(<PinPad value="1234" status="idle" />));
    expect(digits()[3]?.dataset.state).toBe("digit");
    expect(litSegments(digits()[3] as HTMLElement)).toBe("bcfg");

    act(() => root.render(<PinPad value="1234" status="success" />));
    for (const digit of digits()) {
      expect(digit.dataset.state).toBe("masked");
      expect(litSegments(digit)).toBe("g");
    }
  });
});
