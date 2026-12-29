const { solveFundingKnapsack, concaveReturn } = require('./knapsack');
const { solveMentorAssignment } = require('./mincostflow');
const { solveWaterFilling } = require('./waterfill');

/**
 * Computes two baselines for funding: equal split and greedy value-per-rupee.
 */
function computeFundingBaselines({ startups, allocatableBudget, minTrancheINR, perStartupCapINR }) {
  const n = startups.length;
  if (n === 0 || allocatableBudget <= 0) {
    return {
      equalSplit: { totalValue: 0, allocatedINR: 0, allocations: [] },
      greedyValuePerRupee: { totalValue: 0, allocatedINR: 0, allocations: [] },
    };
  }

  // 1. Equal split baseline
  const equalTarget = Math.floor(allocatableBudget / n);
  let equalUsed = 0;
  let equalVal = 0;
  const equalAllocations = startups.map((s) => {
    const cap = Number.isFinite(perStartupCapINR) ? perStartupCapINR : Infinity;
    const amt = Math.min(equalTarget, s.fundingRequestedINR, cap);
    const validAmt = amt >= minTrancheINR ? amt : 0;
    const val = validAmt > 0 ? s.expectedValue * concaveReturn(validAmt) : 0;
    equalUsed += validAmt;
    equalVal += val;
    return { startupId: String(s.id), amountINR: validAmt, value: Number(val.toFixed(4)) };
  });

  // 2. Greedy by value per rupee
  const ranked = startups
    .map((s) => {
      const cap = Number.isFinite(perStartupCapINR) ? perStartupCapINR : Infinity;
      const req = Math.min(Math.max(0, s.fundingRequestedINR), cap);
      const val = req >= minTrancheINR ? s.expectedValue * concaveReturn(req) : 0;
      const ratio = req > 0 ? val / req : 0;
      return { startup: s, req, val, ratio };
    })
    .sort((a, b) => b.ratio - a.ratio);

  let rem = allocatableBudget;
  let greedyUsed = 0;
  let greedyVal = 0;
  const greedyMap = new Map();
  for (const item of ranked) {
    if (item.req >= minTrancheINR && item.req > 0 && item.req <= rem) {
      rem -= item.req;
      greedyUsed += item.req;
      greedyVal += item.val;
      greedyMap.set(String(item.startup.id), {
        startupId: String(item.startup.id),
        amountINR: item.req,
        value: Number(item.val.toFixed(4)),
      });
    } else {
      greedyMap.set(String(item.startup.id), {
        startupId: String(item.startup.id),
        amountINR: 0,
        value: 0,
      });
    }
  }

  return {
    equalSplit: {
      totalValue: Number(equalVal.toFixed(4)),
      allocatedINR: equalUsed,
      allocations: equalAllocations,
    },
    greedyValuePerRupee: {
      totalValue: Number(greedyVal.toFixed(4)),
      allocatedINR: greedyUsed,
      allocations: startups.map((s) => greedyMap.get(String(s.id))),
    },
  };
}

function pctImprovement(optimized, baseline) {
  if (baseline <= 0) return optimized > 0 ? 100 : 0;
  return Number((((optimized - baseline) / baseline) * 100).toFixed(2));
}

/**
 * Orchestrates funding knapsack, mentor min-cost flow, and water-filling
 * for seats, lab hours, and cloud credits, plus baselines and explanations.
 */
function runAllocationScenario({
  startups,
  mentors,
  budget,
  constraints = {},
  dataSource = 'synthetic',
}) {
  const reservePct = constraints.reservePct ?? 10;
  const minTrancheINR = constraints.minTrancheINR ?? 100000;
  const perStartupCapINR = constraints.perStartupCapINR ?? Infinity;

  const fundingRes = solveFundingKnapsack({
    startups,
    budgetINR: budget.fundingINR,
    reservePct,
    minTrancheINR,
    perStartupCapINR,
  });

  const mentorRes = solveMentorAssignment({
    startups,
    mentors: mentors.slice(0, budget.mentorSlots > 0 ? mentors.length : 0),
  });

  // Water-filling weights: struggling startups (lower health) get a bounded uplift (1.0 to 1.5)
  const wfItems = (maxPerStartup) =>
    startups.map((s) => {
      const health = typeof s.healthScore === 'number' ? s.healthScore : 60;
      const uplift = 1 + Math.max(0, (75 - health) / 150);
      return {
        id: String(s.id),
        weight: Number(uplift.toFixed(3)),
        min: 0,
        max: maxPerStartup,
      };
    });

  const seatsRes = solveWaterFilling({
    items: wfItems(Math.max(1, Math.ceil((budget.seats || 0) / Math.max(1, startups.length)) * 2)),
    capacity: budget.seats || 0,
    integerRound: true,
  });

  const labHoursRes = solveWaterFilling({
    items: wfItems(Math.max(1, Math.ceil((budget.labHours || 0) / Math.max(1, startups.length)) * 2)),
    capacity: budget.labHours || 0,
    integerRound: true,
  });

  const cloudRes = solveWaterFilling({
    items: wfItems(budget.cloudCreditsINR || 0),
    capacity: budget.cloudCreditsINR || 0,
    integerRound: true,
  });

  const baselines = computeFundingBaselines({
    startups,
    allocatableBudget: fundingRes.allocatableBudgetINR,
    minTrancheINR,
    perStartupCapINR,
  });

  const improvementVsEqualPct = pctImprovement(
    fundingRes.totalValue,
    baselines.equalSplit.totalValue
  );
  const improvementVsGreedyPct = pctImprovement(
    fundingRes.totalValue,
    baselines.greedyValuePerRupee.totalValue
  );

  const mentorByStartup = new Map(mentorRes.assignments.map((a) => [a.startupId, a]));
  const seatsByStartup = new Map(seatsRes.allocations.map((a) => [a.id, a]));
  const labByStartup = new Map(labHoursRes.allocations.map((a) => [a.id, a]));
  const cloudByStartup = new Map(cloudRes.allocations.map((a) => [a.id, a]));

  const perStartup = fundingRes.allocations.map((f, idx) => {
    const st = startups[idx];
    const sid = String(st.id);
    const m = mentorByStartup.get(sid) || null;
    const seatAlloc = seatsByStartup.get(sid);
    const labAlloc = labByStartup.get(sid);
    const cloudAlloc = cloudByStartup.get(sid);

    const sharePct =
      fundingRes.allocatedINR > 0
        ? Number(((f.amountINR / fundingRes.allocatedINR) * 100).toFixed(2))
        : 0;

    let explanation = `${st.name}: `;
    if (f.tier === 'full') {
      explanation += `Full funding (INR ${f.amountINR.toLocaleString('en-IN')}) selected for highest marginal expected value.`;
    } else if (f.tier === 'lean') {
      explanation += `Lean tranche (60%, INR ${f.amountINR.toLocaleString('en-IN')}) selected due to ${f.bindingConstraint}.`;
    } else {
      explanation += `No funding allocated (${f.bindingConstraint}).`;
    }

    return {
      startupId: sid,
      name: st.name,
      fundingTier: f.tier,
      fundingINR: f.amountINR,
      fundingSharePct: sharePct,
      expectedValue: f.value,
      bindingConstraint: f.bindingConstraint,
      mentorId: m ? m.mentorId : null,
      mentorFitScore: m ? m.fitScore : null,
      seats: seatAlloc ? seatAlloc.amount : 0,
      labHours: labAlloc ? labAlloc.amount : 0,
      cloudCreditsINR: cloudAlloc ? cloudAlloc.amount : 0,
      explanation,
    };
  });

  return {
    result: {
      perStartup,
      mentorAssignments: mentorRes.assignments,
      unassignedMentors: mentorRes.unassigned,
      summary: {
        totalExpectedValue: fundingRes.totalValue,
        totalFitScore: mentorRes.totalFitScore,
        used: {
          fundingINR: fundingRes.allocatedINR,
          mentorSlots: mentorRes.assignments.length,
          seats: seatsRes.totalAllocated,
          labHours: labHoursRes.totalAllocated,
          cloudCreditsINR: cloudRes.totalAllocated,
        },
        unused: {
          fundingINR: fundingRes.unusedINR,
          reserveINR: fundingRes.reserveINR,
          seats: seatsRes.unused,
          labHours: labHoursRes.unused,
          cloudCreditsINR: cloudRes.unused,
        },
      },
    },
    baselines: {
      equalSplit: baselines.equalSplit,
      greedyValuePerRupee: baselines.greedyValuePerRupee,
      improvementVsEqualPct,
      improvementVsGreedyPct,
    },
    dataSource,
    disclaimer: `Decision support only. Expected values derived from ${dataSource} model.`,
  };
}

/**
 * Computes per-startup and summary deltas between two allocation plans (B - A).
 */
function comparePlans(planA, planB) {
  const mapA = new Map((planA.result.perStartup || []).map((s) => [String(s.startupId), s]));
  const mapB = new Map((planB.result.perStartup || []).map((s) => [String(s.startupId), s]));
  const allIds = new Set([...mapA.keys(), ...mapB.keys()]);

  const startupDeltas = [];
  for (const id of allIds) {
    const a = mapA.get(id) || { fundingINR: 0, seats: 0, labHours: 0, cloudCreditsINR: 0, name: id };
    const b = mapB.get(id) || { fundingINR: 0, seats: 0, labHours: 0, cloudCreditsINR: 0, name: id };
    startupDeltas.push({
      startupId: id,
      name: b.name || a.name,
      fundingDeltaINR: (b.fundingINR || 0) - (a.fundingINR || 0),
      seatsDelta: (b.seats || 0) - (a.seats || 0),
      labHoursDelta: (b.labHours || 0) - (a.labHours || 0),
      cloudCreditsDeltaINR: (b.cloudCreditsINR || 0) - (a.cloudCreditsINR || 0),
    });
  }

  const sumA = planA.result.summary;
  const sumB = planB.result.summary;

  return {
    planAId: String(planA._id || 'A'),
    planBId: String(planB._id || 'B'),
    summaryDelta: {
      expectedValueDelta: Number((sumB.totalExpectedValue - sumA.totalExpectedValue).toFixed(4)),
      fundingDeltaINR: sumB.used.fundingINR - sumA.used.fundingINR,
      mentorSlotsDelta: sumB.used.mentorSlots - sumA.used.mentorSlots,
      seatsDelta: sumB.used.seats - sumA.used.seats,
      labHoursDelta: sumB.used.labHours - sumA.used.labHours,
      cloudCreditsDeltaINR: sumB.used.cloudCreditsINR - sumA.used.cloudCreditsINR,
    },
    startupDeltas,
  };
}

module.exports = {
  runAllocationScenario,
  comparePlans,
  computeFundingBaselines,
};
