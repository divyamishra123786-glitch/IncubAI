/**
 * Pure stateless financial unit-economics calculator.
 * All monetary inputs/outputs are in INR (or consistent currency units).
 */

/**
 * Computes revenue, expenses, profit, margin, growth, break-even, and margin of safety.
 *
 * @param {{
 *   price: number,
 *   units: number,
 *   fixedCost: number,
 *   variableCost: number,
 *   previousRevenue?: number | null
 * }} input
 */
function calculateFinancials({ price, units, fixedCost, variableCost, previousRevenue = null }) {
  const P = Number(price);
  const Q = Number(units);
  const F = Number(fixedCost);
  const V = Number(variableCost);

  if (
    !Number.isFinite(P) || P < 0 ||
    !Number.isFinite(Q) || Q < 0 ||
    !Number.isFinite(F) || F < 0 ||
    !Number.isFinite(V) || V < 0
  ) {
    throw new Error('Financial inputs must be non-negative finite numbers');
  }

  const revenue = P * Q;
  const expenses = F + V * Q;
  const profit = revenue - expenses;
  const marginPct = revenue > 0 ? Number(((profit / revenue) * 100).toFixed(2)) : null;

  let growthPct = null;
  if (previousRevenue !== null && previousRevenue !== undefined) {
    const prev = Number(previousRevenue);
    if (Number.isFinite(prev) && prev > 0) {
      growthPct = Number((((revenue - prev) / prev) * 100).toFixed(2));
    }
  }

  let breakEvenUnits = null;
  let breakEvenRevenue = null;
  if (F === 0 && P > V) {
    breakEvenUnits = 0;
    breakEvenRevenue = 0;
  } else if (P > V) {
    breakEvenUnits = Math.ceil(F / (P - V));
    breakEvenRevenue = breakEvenUnits * P;
  }

  let marginOfSafetyPct = null;
  if (Q > 0 && breakEvenUnits !== null) {
    marginOfSafetyPct = Number((((Q - breakEvenUnits) / Q) * 100).toFixed(2));
  }

  return {
    revenue: Number(revenue.toFixed(2)),
    expenses: Number(expenses.toFixed(2)),
    profit: Number(profit.toFixed(2)),
    marginPct,
    growthPct,
    breakEvenUnits,
    breakEvenRevenue: breakEvenRevenue !== null ? Number(breakEvenRevenue.toFixed(2)) : null,
    marginOfSafetyPct,
  };
}

module.exports = { calculateFinancials };
