const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { mulberry32 } = require('../src/engines/synthetic');
const { solveFundingKnapsack, concaveReturn } = require('../src/engines/allocation/knapsack');
const { solveMentorAssignment, computeFitScore } = require('../src/engines/allocation/mincostflow');
const { solveWaterFilling } = require('../src/engines/allocation/waterfill');

describe('Optimization Engines (Brute-Force & Invariant Verification)', () => {
  it('Multiple-Choice Knapsack matches brute force on 200 random small instances', () => {
    const rng = mulberry32(2026);

    for (let trial = 0; trial < 200; trial += 1) {
      const n = 4;
      // Use small integer budgets <= 5000 so unitSize = 1 (exact DP)
      const budgetINR = 500 + Math.floor(rng() * 3500);
      const reservePct = 0;
      const minTrancheINR = 100;

      const startups = Array.from({ length: n }, (_, i) => ({
        id: `s${i}`,
        fundingRequestedINR: 200 + Math.floor(rng() * 1500),
        expectedValue: 0.2 + rng() * 0.8,
      }));

      const dpRes = solveFundingKnapsack({
        startups,
        budgetINR,
        reservePct,
        minTrancheINR,
      });

      assert.ok(dpRes.allocatedINR <= budgetINR);

      // Brute force over 3^4 = 81 combinations
      let bestBrute = 0;
      const optsPerStartup = startups.map((s) => {
        const opts = [{ amt: 0, val: 0 }];
        const lean = Math.round(s.fundingRequestedINR * 0.6);
        const full = Math.round(s.fundingRequestedINR);
        if (lean >= minTrancheINR && lean <= budgetINR) {
          opts.push({ amt: lean, val: s.expectedValue * concaveReturn(lean) });
        }
        if (full >= minTrancheINR && full > lean && full <= budgetINR) {
          opts.push({ amt: full, val: s.expectedValue * concaveReturn(full) });
        }
        return opts;
      });

      function dfs(idx, used, val) {
        if (used > budgetINR) return;
        if (idx === n) {
          if (val > bestBrute) bestBrute = val;
          return;
        }
        for (const o of optsPerStartup[idx]) {
          dfs(idx + 1, used + o.amt, val + o.val);
        }
      }
      dfs(0, 0, 0);

      assert.ok(
        Math.abs(dpRes.totalValue - bestBrute) < 1e-3,
        `Trial ${trial}: DP=${dpRes.totalValue} vs Brute=${bestBrute}`
      );
    }
  });

  it('Min-Cost Max-Flow matches brute force on 100 random small instances', () => {
    const rng = mulberry32(777);
    const skillPool = ['saas', 'gtm', 'finance', 'ai', 'iot'];

    for (let trial = 0; trial < 100; trial += 1) {
      const S = 4;
      const M = 3;
      const startups = Array.from({ length: S }, (_, i) => ({
        id: `st${i}`,
        needs: [
          skillPool[Math.floor(rng() * skillPool.length)],
          skillPool[Math.floor(rng() * skillPool.length)],
        ],
      }));
      const mentors = Array.from({ length: M }, (_, j) => ({
        id: `m${j}`,
        skills: [
          skillPool[Math.floor(rng() * skillPool.length)],
          skillPool[Math.floor(rng() * skillPool.length)],
        ],
        capacityStartups: 1 + Math.floor(rng() * 2),
        currentLoad: 0,
      }));

      const flowRes = solveMentorAssignment({ startups, mentors });

      // Verify mentor capacities respected
      const load = new Map();
      for (const a of flowRes.assignments) {
        load.set(a.mentorId, (load.get(a.mentorId) || 0) + 1);
      }
      for (const m of mentors) {
        assert.ok((load.get(m.id) || 0) <= m.capacityStartups);
      }

      // Brute force max cardinality then max fitScore (min cost)
      let bestCount = -1;
      let bestFit = -1;
      const remCap = mentors.map((m) => m.capacityStartups);

      function search(idx, count, fitSum) {
        if (idx === S) {
          if (count > bestCount || (count === bestCount && fitSum > bestFit)) {
            bestCount = count;
            bestFit = fitSum;
          }
          return;
        }
        // Try assigning to each mentor with remaining capacity
        for (let j = 0; j < M; j += 1) {
          if (remCap[j] > 0) {
            remCap[j] -= 1;
            const f = computeFitScore(
              startups[idx].needs,
              mentors[j].skills,
              mentors[j].capacityStartups,
              mentors[j].capacityStartups
            );
            search(idx + 1, count + 1, fitSum + f);
            remCap[j] += 1;
          }
        }
        // Or leave unassigned
        search(idx + 1, count, fitSum);
      }
      search(0, 0, 0);

      assert.equal(flowRes.assignments.length, bestCount, `Trial ${trial} count mismatch`);
      assert.equal(flowRes.totalFitScore, bestFit, `Trial ${trial} fit mismatch`);
    }
  });

  it('Water-filling satisfies bounds, capacity, max-min fairness, and largest-remainder sums', () => {
    const items = [
      { id: 'a', weight: 1.0, min: 2, max: 10 },
      { id: 'b', weight: 2.0, min: 1, max: 8 },
      { id: 'c', weight: 1.5, min: 3, max: 12 },
      { id: 'd', weight: 0.5, min: 0, max: 5 },
    ];
    const capacity = 20;

    const res = solveWaterFilling({ items, capacity, integerRound: true });
    assert.equal(res.totalAllocated, capacity);
    assert.equal(res.unused, 0);

    for (const a of res.allocations) {
      assert.ok(a.amount >= a.min, `${a.id} below min`);
      assert.ok(a.amount <= a.max, `${a.id} above max`);
    }

    // Max-min fairness on continuous rawAmounts:
    // If raw_i < max_i and raw_j > min_j then raw_i / weight_i >= raw_j / weight_j - eps
    for (const i of res.allocations) {
      for (const j of res.allocations) {
        if (i.rawAmount < i.max - 1e-6 && j.rawAmount > j.min + 1e-6) {
          assert.ok(
            i.rawAmount / i.weight >= j.rawAmount / j.weight - 1e-5,
            `Fairness violated between ${i.id} and ${j.id}`
          );
        }
      }
    }
  });
});
