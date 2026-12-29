const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { forecastRunway } = require('../src/engines/forecast');
const { computeHealthScore } = require('../src/engines/health');

describe('Monte Carlo Runway Forecast & Health Score', () => {
  describe('forecastRunway', () => {
    it('refuses history shorter than 3 months', () => {
      assert.throws(
        () =>
          forecastRunway([
            { month: '2026-01', revenueINR: 10000, burnINR: 50000, cashINR: 500000 },
            { month: '2026-02', revenueINR: 12000, burnINR: 50000, cashINR: 462000 },
          ]),
        (err) => err.code === 'INSUFFICIENT_HISTORY'
      );
    });

    it('is reproducible with a seed and satisfies P10 <= P50 <= P90', () => {
      const history = [
        { month: '2026-01', revenueINR: 50000, burnINR: 150000, cashINR: 900000 },
        { month: '2026-02', revenueINR: 60000, burnINR: 155000, cashINR: 805000 },
        { month: '2026-03', revenueINR: 72000, burnINR: 160000, cashINR: 717000 },
      ];

      const f1 = forecastRunway(history, { seed: 99, simulations: 1000 });
      const f2 = forecastRunway(history, { seed: 99, simulations: 1000 });

      assert.deepEqual(f1, f2);
      assert.ok(f1.p10Months <= f1.p50Months);
      assert.ok(f1.p50Months <= f1.p90Months);
      assert.equal(f1.monthlyBands.length, 24);
      for (const band of f1.monthlyBands) {
        assert.ok(band.p10Cash <= band.p50Cash);
        assert.ok(band.p50Cash <= band.p90Cash);
      }
    });

    it('handles constant series and zero revenue cleanly', () => {
      const zeroRev = [
        { month: '2026-01', revenueINR: 0, burnINR: 100000, cashINR: 1000000 },
        { month: '2026-02', revenueINR: 0, burnINR: 100000, cashINR: 900000 },
        { month: '2026-03', revenueINR: 0, burnINR: 100000, cashINR: 800000 },
      ];

      const res = forecastRunway(zeroRev, { seed: 42, simulations: 500 });
      assert.ok(Number.isFinite(res.p50Months));
      assert.ok(res.p50Months > 0 && res.p50Months < 15);
      assert.equal(res.monthlyBands[0].p50Revenue, 0);
    });
  });

  describe('computeHealthScore', () => {
    it('sums breakdown to total score when all inputs are available', () => {
      const health = computeHealthScore({
        modelProbability: 0.8,
        runwayMonths: 18,
        kpis: [
          {
            month: '2026-01',
            revenueINR: 100000,
            burnINR: 100000,
            cashINR: 1800000,
            milestonesDone: 4,
            milestonesPlanned: 4,
            mentorSessions: 1,
          },
          {
            month: '2026-02',
            revenueINR: 130000,
            burnINR: 100000,
            cashINR: 1800000,
            milestonesDone: 4,
            milestonesPlanned: 4,
            mentorSessions: 1,
          },
        ],
        lastMentorSessionAt: '2026-12-20T00:00:00Z',
        now: new Date('2026-12-29T00:00:00Z'),
      });

      assert.equal(health.confidence, 1);
      const sum =
        health.breakdown.modelProbability.score +
        health.breakdown.runway.score +
        health.breakdown.kpiTrend.score +
        health.breakdown.milestoneCompletion.score +
        health.breakdown.mentorEngagement.score;
      assert.ok(Math.abs(sum - health.score) <= 0.3);
      assert.equal(health.category, 'healthy');
      assert.equal(health.flags.length, 0);
    });

    it('reduces confidence on missing inputs and triggers all 4 early-warning flags', () => {
      const health = computeHealthScore({
        modelProbability: null,
        runwayMonths: 3.5,
        kpis: [
          {
            month: '2026-01',
            revenueINR: 100000,
            burnINR: 200000,
            cashINR: 700000,
            milestonesDone: 1,
            milestonesPlanned: 4,
            mentorSessions: 0,
          },
          {
            month: '2026-02',
            revenueINR: 80000,
            burnINR: 200000,
            cashINR: 700000,
            milestonesDone: 1,
            milestonesPlanned: 4,
            mentorSessions: 0,
          },
          {
            month: '2026-03',
            revenueINR: 60000,
            burnINR: 200000,
            cashINR: 700000,
            milestonesDone: 1,
            milestonesPlanned: 4,
            mentorSessions: 0,
          },
        ],
        lastMentorSessionAt: '2026-10-01T00:00:00Z',
        now: new Date('2026-12-29T00:00:00Z'),
      });

      assert.equal(health.confidence, 0.6);
      assert.equal(health.breakdown.modelProbability.available, false);
      const flagCodes = health.flags.map((f) => f.code).sort();
      assert.deepEqual(flagCodes, [
        'LOW_MILESTONES',
        'LOW_RUNWAY',
        'REVENUE_DECLINE',
        'STALE_MENTORING',
      ]);
    });
  });
});
