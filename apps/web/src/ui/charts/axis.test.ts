import { describe, expect, it } from "vitest";
import { formatTick, niceScale, timeTicks } from "./axis";

describe("niceScale", () => {
  it("rundet auf 4 bis 5 runde Teilstriche von 0 an", () => {
    for (const value of [3, 4, 7, 12, 30, 42, 100, 480, 1234, 9999, 42029]) {
      const { ticks, max } = niceScale(value);
      expect(ticks[0]).toBe(0);
      expect(ticks.at(-1)).toBe(max);
      expect(max).toBeGreaterThanOrEqual(value);
      expect(ticks.length).toBeGreaterThanOrEqual(4);
      expect(ticks.length).toBeLessThanOrEqual(5);
    }
  });

  it("nimmt Schritte 1, 2, 5 je Zehnerpotenz, 2,5 erst ab 25", () => {
    expect(niceScale(42_029)).toMatchObject({
      step: 20_000,
      max: 60_000,
      ticks: [0, 20_000, 40_000, 60_000],
    });
    expect(niceScale(100).ticks).toEqual([0, 25, 50, 75, 100]);
    expect(niceScale(30).ticks).toEqual([0, 10, 20, 30]);
    expect(niceScale(7).ticks).toEqual([0, 2, 4, 6, 8]);
  });

  it("bleibt bei ganzen Zahlen ohne Nachkommastellen", () => {
    for (const value of [0, 1, 2, 3, 5, 9, 11, 17, 33])
      for (const tick of niceScale(value).ticks)
        expect(Number.isInteger(tick)).toBe(true);
  });

  it("hat auch ohne Werte oder mit ungültigen Werten eine Achse", () => {
    expect(niceScale(0).ticks).toEqual([0, 1, 2, 3]);
    expect(niceScale(Number.NaN).ticks).toEqual([0, 1, 2, 3]);
  });
});

describe("timeTicks", () => {
  // Lokale Zeit, damit die Tests unabhängig von der Zeitzone laufen.
  const at = (day: number, hour = 0, minute = 0) =>
    new Date(2026, 11, day, hour, minute).getTime();

  it("setzt bei mehreren Tagen runde Tagesmarken ohne Uhrzeit", () => {
    const { ticks, withTime } = timeTicks(at(1, 18), at(6, 20));
    expect(withTime).toBe(false);
    expect(ticks.map((t) => formatTick(t, { withTime }))).toEqual([
      "02.12.",
      "03.12.",
      "04.12.",
      "05.12.",
      "06.12.",
    ]);
  });

  it("zeigt bei Zeiträumen unter etwa zwei Tagen die Uhrzeit", () => {
    const { ticks, withTime } = timeTicks(at(5, 9, 10), at(5, 21, 40));
    expect(withTime).toBe(true);
    expect(ticks.map((t) => formatTick(t, { withTime }))).toEqual([
      "05.12. 10:00",
      "05.12. 12:00",
      "05.12. 14:00",
      "05.12. 16:00",
      "05.12. 18:00",
      "05.12. 20:00",
    ]);
  });

  it("liefert immer 4 bis 6 Marken in aufsteigender Reihenfolge im Zeitraum", () => {
    const first = at(1, 7, 13);
    for (const hours of [3, 11, 26, 40, 60, 100, 170, 400, 1200, 6000]) {
      const last = first + hours * 3_600_000;
      const { ticks } = timeTicks(first, last);
      expect(ticks.length).toBeGreaterThanOrEqual(4);
      expect(ticks.length).toBeLessThanOrEqual(6);
      expect(ticks[0]).toBeGreaterThanOrEqual(first);
      expect(ticks.at(-1)).toBeLessThanOrEqual(last);
      expect([...ticks].sort((a, b) => a - b)).toEqual(ticks);
    }
  });

  it("verteilt auf schmalem Raum weniger Marken", () => {
    const { ticks } = timeTicks(at(1), at(8), { minCount: 3, maxCount: 4 });
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(ticks.length).toBeLessThanOrEqual(4);
  });

  it("verträgt einen einzelnen Zeitpunkt", () => {
    expect(timeTicks(at(1), at(1)).ticks).toEqual([at(1)]);
  });

  it("hängt bei langen Zeiträumen das Jahr an", () => {
    expect(formatTick(at(5, 18, 30), { withTime: false, withYear: true })).toBe(
      "05.12.26",
    );
    expect(formatTick(at(5, 18, 30), { withTime: true })).toBe("05.12. 18:30");
  });
});
