/**
 * Multiple-Choice Knapsack solver (exact Dynamic Programming) for startup funding allocation.
 * Each startup offers up to 3 options: none (0%), lean (60%), full (100%).
 */

function concaveReturn(amountINR) {
  if (amountINR <= 0) return 0;
  return Math.pow(amountINR / 100000, 0.65);
}

/**
 * Solves funding allocation using exact 0/1 Multiple-Choice Knapsack DP.
 *
 * @param {{
 *   startups: Array<{ id: string, name?: string, fundingRequestedINR: number, expectedValue: number }>,
 *   budgetINR: number,
 *   reservePct?: number,
 *   minTrancheINR?: number,
 *   perStartupCapINR?: number,
 *   maxUnits?: number
 * }} params
 */
function solveFundingKnapsack({
  startups,
  budgetINR,
  reservePct = 10,
  minTrancheINR = 100000,
  perStartupCapINR = Infinity,
  maxUnits = 5000,
}) {
  const totalBudget = Math.max(0, Number(budgetINR) || 0);
  const clampedReservePct = Math.min(95, Math.max(0, Number(reservePct) || 0));
  const reserveINR = Math.round((totalBudget * clampedReservePct) / 100);
  const allocatableBudget = Math.max(0, totalBudget - reserveINR);

  const unitSize =
    allocatableBudget <= 0 ? 1 : Math.max(1, Math.ceil(allocatableBudget / maxUnits));
  const capacityUnits = Math.floor(allocatableBudget / unitSize);

  const groups = startups.map((s) => {
    const req = Math.max(0, Number(s.fundingRequestedINR) || 0);
    const ev = Math.max(0, Number(s.expectedValue) || 0);
    const cap = Number.isFinite(perStartupCapINR) ? Math.max(0, perStartupCapINR) : Infinity;

    const options = [{ tier: 'none', amountINR: 0, costUnits: 0, value: 0, capped: false }];

    const leanRaw = Math.round(req * 0.6);
    const leanAmt = Math.min(cap, leanRaw);
    if (leanAmt >= minTrancheINR && leanAmt > 0 && leanAmt <= allocatableBudget) {
      options.push({
        tier: 'lean',
        amountINR: leanAmt,
        costUnits: Math.ceil(leanAmt / unitSize),
        value: ev * concaveReturn(leanAmt),
        capped: leanRaw > cap,
      });
    }

    const fullRaw = Math.round(req);
    const fullAmt = Math.min(cap, fullRaw);
    if (fullAmt >= minTrancheINR && fullAmt > leanAmt && fullAmt <= allocatableBudget) {
      options.push({
        tier: 'full',
        amountINR: fullAmt,
        costUnits: Math.ceil(fullAmt / unitSize),
        value: ev * concaveReturn(fullAmt),
        capped: fullRaw > cap,
      });
    }

    return { startup: s, options };
  });

  const n = groups.length;
  let dp = new Float64Array(capacityUnits + 1);
  const choice = Array.from({ length: n }, () => new Int8Array(capacityUnits + 1));

  for (let i = 0; i < n; i += 1) {
    const nextDp = new Float64Array(capacityUnits + 1);
    const opts = groups[i].options;

    for (let w = 0; w <= capacityUnits; w += 1) {
      let bestVal = dp[w];
      let bestIdx = 0;

      for (let k = 1; k < opts.length; k += 1) {
        const opt = opts[k];
        if (opt.costUnits <= w) {
          const cand = dp[w - opt.costUnits] + opt.value;
          if (cand > bestVal + 1e-12) {
            bestVal = cand;
            bestIdx = k;
          }
        }
      }

      nextDp[w] = bestVal;
      choice[i][w] = bestIdx;
    }
    dp = nextDp;
  }

  // Backtrack optimal choices
  const selected = new Array(n);
  let remW = capacityUnits;
  for (let i = n - 1; i >= 0; i -= 1) {
    const idx = choice[i][remW];
    const opt = groups[i].options[idx];
    selected[i] = opt;
    remW -= opt.costUnits;
  }

  let allocatedINR = 0;
  let totalValue = 0;
  const allocations = groups.map((g, i) => {
    const opt = selected[i];
    allocatedINR += opt.amountINR;
    totalValue += opt.value;

    let bindingConstraint = 'none';
    if (opt.tier === 'none' && g.startup.fundingRequestedINR > 0) {
      bindingConstraint =
        g.options.length === 1 ? 'below_min_tranche' : 'budget_limit';
    } else if (opt.capped) {
      bindingConstraint = 'per_startup_cap';
    } else if (opt.tier === 'lean') {
      bindingConstraint = 'budget_limit';
    }

    return {
      startupId: String(g.startup.id),
      tier: opt.tier,
      amountINR: opt.amountINR,
      requestedINR: g.startup.fundingRequestedINR,
      value: Number(opt.value.toFixed(4)),
      bindingConstraint,
    };
  });

  return {
    allocations,
    totalValue: Number(totalValue.toFixed(4)),
    allocatedINR,
    reserveINR,
    unusedINR: Math.max(0, totalBudget - reserveINR - allocatedINR),
    allocatableBudgetINR: allocatableBudget,
  };
}

module.exports = {
  solveFundingKnapsack,
  concaveReturn,
};
