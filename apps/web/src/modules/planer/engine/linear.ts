export const precision = 1e-9;

export interface UpperBound {
  coefficients: readonly number[];
  limit: number;
}

/**
 * Primal simplex for nonnegative variables and upper bounds with nonnegative
 * right-hand sides. The slack basis represents the feasible zero-flow plan.
 * Objective rows are ordered by priority. A pivot improves the first objective
 * with a nonzero reduced cost and preserves every earlier one.
 */
export function maximize(
  bounds: readonly UpperBound[],
  objectives: readonly (readonly number[])[],
): { values: number[]; unbounded: boolean } {
  const variables = objectives[0].length;
  const width = variables + bounds.length;
  const basis = bounds.map((_, index) => variables + index);
  const balances = bounds.map(({ coefficients, limit }, index) => {
    const row = new Float64Array(width + 1);
    row.set(coefficients);
    row[basis[index]] = 1;
    row[width] = limit;
    return row;
  });
  const costs = objectives.map((objective) => {
    const row = new Float64Array(width + 1);
    row.set(objective.map((value) => -value));
    return row;
  });
  const rows = [...balances, ...costs];
  let unbounded = false;

  while (true) {
    // Bland's rule uses variable indices for both choices to avoid cycling.
    let entering = -1;
    for (let column = 0; column < width; column++) {
      const cost = costs.find((row) => Math.abs(row[column]) > precision);
      if (cost && cost[column] < 0) {
        entering = column;
        break;
      }
    }
    if (entering === -1) break;

    let leaving = -1;
    let minRatio = Infinity;
    for (const [index, row] of balances.entries()) {
      if (row[entering] <= precision) continue;
      const ratio = Math.max(0, row[width]) / row[entering];
      if (
        leaving === -1 ||
        ratio < minRatio ||
        (ratio === minRatio && basis[index] < basis[leaving])
      ) {
        leaving = index;
        minRatio = ratio;
      }
    }
    if (leaving === -1) {
      unbounded = true;
      break;
    }

    const pivot = balances[leaving];
    const divisor = pivot[entering];
    for (let column = 0; column <= width; column++) pivot[column] /= divisor;
    for (const row of rows) {
      if (row === pivot || row[entering] === 0) continue;
      const factor = row[entering];
      for (let column = 0; column <= width; column++)
        row[column] -= factor * pivot[column];
    }
    basis[leaving] = entering;
  }

  const values = Array<number>(variables).fill(0);
  for (const [index, column] of basis.entries()) {
    if (column < variables)
      values[column] = Math.max(0, balances[index][width]);
  }
  return { values, unbounded };
}
