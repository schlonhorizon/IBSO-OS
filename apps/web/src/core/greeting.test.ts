import { describe, expect, it } from "vitest";
import { greetingFor } from "./greeting";

const at = (hour: number, minute: number) =>
  new Date(2026, 11, 10, hour, minute);

describe("greetingFor", () => {
  it.each([
    [0, 0, "Guten Abend"],
    [4, 59, "Guten Abend"],
    [5, 0, "Guten Morgen"],
    [10, 59, "Guten Morgen"],
    [11, 0, "Guten Tag"],
    [17, 59, "Guten Tag"],
    [18, 0, "Guten Abend"],
    [23, 59, "Guten Abend"],
  ])("%i:%i Uhr -> %s", (hour, minute, expected) => {
    expect(greetingFor(at(hour, minute))).toBe(expected);
  });
});
