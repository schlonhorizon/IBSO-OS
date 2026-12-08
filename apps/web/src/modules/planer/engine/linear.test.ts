import { describe, expect, it } from "vitest";
import { maximize } from "../../../../../../packages/shared/src/planer-engine/linear.ts";

describe("maximize", () => {
  it("reaches the optimum from a degenerate basis", () => {
    // The first two constraints start tight at zero. The second, multiplied
    // by 18, bounds the objective by x1 - 30*x2 - 42*x4 <= x1 <= 1.
    // x1 = x3 = 1 and x2 = x4 = 0 attain the bound.
    const result = maximize(
      [
        { coefficients: [0.5, -5.5, -2.5, 9], limit: 0 },
        { coefficients: [0.5, -1.5, -0.5, 1], limit: 0 },
        { coefficients: [1, 0, 0, 0], limit: 1 },
      ],
      [[10, -57, -9, -24]],
    );
    expect(result).toEqual({ values: [1, 0, 1, 0], unbounded: false });
  });

  it("detects an unbounded direction", () => {
    // x <= y holds for x = y at every nonnegative rate, so x has no finite maximum.
    expect(
      maximize([{ coefficients: [1, -1], limit: 0 }], [[1, 0]]).unbounded,
    ).toBe(true);
  });

  it("uses the second objective to break a tie", () => {
    // Every x + y = 1 maximizes the first objective. Maximizing y chooses (0, 1).
    expect(
      maximize(
        [
          { coefficients: [1, 1], limit: 1 },
          { coefficients: [1, 0], limit: 1 },
        ],
        [
          [1, 1],
          [0, 1],
        ],
      ),
    ).toEqual({ values: [0, 1], unbounded: false });
  });
});
