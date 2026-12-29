/**
 * Weighted Max-Min Fair Water-Filling solver for divisible resources
 * (seats, lab hours, cloud credits) with Largest Remainder integer rounding.
 */

/**
 * Distributes `capacity` fairly across `items` with per-item `[min, max]` bounds and `weight`.
 *
 * @param {{
 *   items: Array<{ id: string, weight: number, min?: number, max?: number }>,
 *   capacity: number,
 *   integerRound?: boolean
 * }} params
 */
function solveWaterFilling({ items, capacity, integerRound = true }) {
  const cap = Math.max(0, Number(capacity) || 0);
  if (!Array.isArray(items) || items.length === 0) {
    return { allocations: [], totalAllocated: 0, unused: cap };
  }

  const normalized = items.map((item) => {
    const min = Math.max(0, Number(item.min) || 0);
    const max = Math.max(min, Number.isFinite(item.max) ? Number(item.max) : cap);
    const weight = Math.max(1e-6, Number(item.weight) || 1);
    return { id: String(item.id), weight, min, max };
  });

  const sumMin = normalized.reduce((s, it) => s + it.min, 0);
  const sumMax = normalized.reduce((s, it) => s + it.max, 0);

  let raw;
  if (cap <= 0) {
    raw = normalized.map(() => 0);
  } else if (sumMin >= cap) {
    // Scale down mins proportionally if total minimum exceeds capacity
    const ratio = cap / sumMin;
    raw = normalized.map((it) => it.min * ratio);
  } else if (sumMax <= cap) {
    raw = normalized.map((it) => it.max);
  } else {
    // Binary search for water level lambda >= 0
    let lo = 0;
    let hi = Math.max(...normalized.map((it) => it.max / it.weight));

    for (let iter = 0; iter < 90; iter += 1) {
      const mid = (lo + hi) / 2;
      let total = 0;
      for (const it of normalized) {
        total += Math.min(it.max, Math.max(it.min, mid * it.weight));
      }
      if (total < cap) lo = mid;
      else hi = mid;
    }

    const lambda = (lo + hi) / 2;
    raw = normalized.map((it) => Math.min(it.max, Math.max(it.min, lambda * it.weight)));
  }

  let finalAmounts;
  if (!integerRound) {
    finalAmounts = raw.map((v) => Number(v.toFixed(4)));
  } else {
    const targetTotal = Math.min(Math.floor(cap), Math.floor(sumMax));
    const floored = raw.map((v) => Math.floor(v));
    let currentSum = floored.reduce((a, b) => a + b, 0);
    let remainder = Math.max(0, targetTotal - currentSum);

    const indexed = raw
      .map((v, idx) => ({
        idx,
        id: normalized[idx].id,
        frac: v - floored[idx],
        canIncrement: floored[idx] + 1 <= normalized[idx].max,
      }))
      .filter((x) => x.canIncrement)
      .sort((a, b) => (b.frac !== a.frac ? b.frac - a.frac : a.id.localeCompare(b.id)));

    finalAmounts = [...floored];
    for (let k = 0; k < indexed.length && remainder > 0; k += 1) {
      finalAmounts[indexed[k].idx] += 1;
      remainder -= 1;
    }
  }

  const totalAllocated = finalAmounts.reduce((a, b) => a + b, 0);
  const allocations = normalized.map((it, idx) => ({
    id: it.id,
    amount: finalAmounts[idx],
    rawAmount: Number(raw[idx].toFixed(4)),
    weight: it.weight,
    min: it.min,
    max: it.max,
    bindingConstraint:
      finalAmounts[idx] >= it.max
        ? 'max_cap'
        : finalAmounts[idx] <= it.min && it.min > 0
          ? 'min_floor'
          : 'capacity_fair_share',
  }));

  return {
    allocations,
    totalAllocated,
    unused: Math.max(0, cap - totalAllocated),
  };
}

module.exports = {
  solveWaterFilling,
};
