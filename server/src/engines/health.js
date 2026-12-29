const { clamp } = require('./features');

const HEALTH_CONFIG = Object.freeze({
  weights: Object.freeze({
    modelProbability: 40,
    runway: 20,
    kpiTrend: 15,
    milestoneCompletion: 15,
    mentorEngagement: 10,
  }),
  thresholds: Object.freeze({
    lowRunwayMonths: 6,
    consecutiveRevenueDropMonths: 2,
    minMilestoneRatio: 0.5,
    staleMentorDays: 45,
    healthyMin: 70,
    watchMin: 45,
  }),
});

/**
 * Computes startup health score (0-100), explicit factor breakdown,
 * confidence (0-1), category, and early-warning flags.
 *
 * Pure function: pass `now` explicitly for deterministic testing.
 *
 * @param {{
 *   modelProbability?: number | null,
 *   runwayMonths?: number | null,
 *   kpis?: Array<{ month: string, revenueINR: number, burnINR: number, cashINR: number, milestonesDone: number, milestonesPlanned: number, mentorSessions: number, createdAt?: Date|string }>,
 *   lastMentorSessionAt?: Date | string | null,
 *   now?: Date
 * }} input
 */
function computeHealthScore(input = {}) {
  const { weights, thresholds } = HEALTH_CONFIG;
  const kpis = Array.isArray(input.kpis) ? input.kpis : [];
  const now = input.now instanceof Date ? input.now : new Date(input.now || 0);

  let availableWeight = 0;
  const totalPossibleWeight = 100;

  // 1. Model probability (40)
  let modelScore = null;
  if (typeof input.modelProbability === 'number' && Number.isFinite(input.modelProbability)) {
    modelScore = clamp(input.modelProbability, 0, 1) * weights.modelProbability;
    availableWeight += weights.modelProbability;
  }

  // 2. Runway (20): 18+ months => full 20; 0 months => 0
  let runwayMonths =
    typeof input.runwayMonths === 'number' && Number.isFinite(input.runwayMonths)
      ? input.runwayMonths
      : null;

  if (runwayMonths === null && kpis.length > 0) {
    const latest = kpis[kpis.length - 1];
    const burn = Number(latest.burnINR) || 0;
    const cash = Number(latest.cashINR) || 0;
    runwayMonths = burn <= 0 ? 36 : clamp(cash / burn, 0, 36);
  }

  let runwayScore = null;
  if (runwayMonths !== null) {
    runwayScore = clamp(runwayMonths / 18, 0, 1) * weights.runway;
    availableWeight += weights.runway;
  }

  // 3. KPI trend (15): revenue momentum across recent KPIs
  let kpiTrendScore = null;
  if (kpis.length >= 2) {
    const prev = Number(kpis[kpis.length - 2].revenueINR) || 0;
    const curr = Number(kpis[kpis.length - 1].revenueINR) || 0;
    const growth = prev > 0 ? (curr - prev) / prev : curr > 0 ? 0.25 : 0;
    // Map [-0.3, +0.3] growth to [0, 1]
    const norm = clamp((growth + 0.3) / 0.6, 0, 1);
    kpiTrendScore = norm * weights.kpiTrend;
    availableWeight += weights.kpiTrend;
  }

  // 4. Milestone completion (15)
  let milestoneScore = null;
  let milestoneRatio = null;
  if (kpis.length > 0) {
    const recent = kpis.slice(-3);
    const done = recent.reduce((s, k) => s + (Number(k.milestonesDone) || 0), 0);
    const planned = recent.reduce((s, k) => s + (Number(k.milestonesPlanned) || 0), 0);
    if (planned > 0) {
      milestoneRatio = clamp(done / planned, 0, 1);
      milestoneScore = milestoneRatio * weights.milestoneCompletion;
      availableWeight += weights.milestoneCompletion;
    }
  }

  // 5. Mentor engagement (10)
  let mentorScore = null;
  if (kpis.length > 0) {
    const recent = kpis.slice(-2);
    const sessions = recent.reduce((s, k) => s + (Number(k.mentorSessions) || 0), 0);
    // 2+ sessions over last 2 months => full 10
    mentorScore = clamp(sessions / 2, 0, 1) * weights.mentorEngagement;
    availableWeight += weights.mentorEngagement;
  }

  const confidence = Number((availableWeight / totalPossibleWeight).toFixed(2));
  const rawKnownSum =
    (modelScore ?? 0) +
    (runwayScore ?? 0) +
    (kpiTrendScore ?? 0) +
    (milestoneScore ?? 0) +
    (mentorScore ?? 0);

  // Scale known components proportionally when some inputs are missing, rather than treating missing as 0
  const totalScore =
    availableWeight > 0
      ? Number(clamp((rawKnownSum / availableWeight) * 100, 0, 100).toFixed(1))
      : 0;

  let category = 'at-risk';
  if (totalScore >= thresholds.healthyMin) category = 'healthy';
  else if (totalScore >= thresholds.watchMin) category = 'watch';

  // Early-warning flags
  const flags = [];
  if (runwayMonths !== null && runwayMonths < thresholds.lowRunwayMonths) {
    flags.push({
      code: 'LOW_RUNWAY',
      severity: 'high',
      reason: `Estimated runway is ${runwayMonths.toFixed(1)} months (below ${thresholds.lowRunwayMonths} months)`,
    });
  }

  if (kpis.length >= 3) {
    const r0 = Number(kpis[kpis.length - 3].revenueINR) || 0;
    const r1 = Number(kpis[kpis.length - 2].revenueINR) || 0;
    const r2 = Number(kpis[kpis.length - 1].revenueINR) || 0;
    if (r1 < r0 && r2 < r1) {
      flags.push({
        code: 'REVENUE_DECLINE',
        severity: 'high',
        reason: 'Monthly revenue declined for two consecutive months',
      });
    }
  }

  if (milestoneRatio !== null && milestoneRatio < thresholds.minMilestoneRatio) {
    flags.push({
      code: 'LOW_MILESTONES',
      severity: 'medium',
      reason: `Milestone completion is ${Math.round(milestoneRatio * 100)}% (below 50%)`,
    });
  }

  let staleMentor = false;
  if (input.lastMentorSessionAt && now.getTime() > 0) {
    const lastMs = new Date(input.lastMentorSessionAt).getTime();
    const diffDays = (now.getTime() - lastMs) / (1000 * 60 * 60 * 24);
    if (diffDays > thresholds.staleMentorDays) {
      staleMentor = true;
    }
  } else if (kpis.length >= 2) {
    const lastTwo = kpis.slice(-2);
    if (lastTwo.every((k) => (Number(k.mentorSessions) || 0) === 0)) {
      staleMentor = true;
    }
  }

  if (staleMentor) {
    flags.push({
      code: 'STALE_MENTORING',
      severity: 'medium',
      reason: 'No mentor session recorded in over 45 days',
    });
  }

  return {
    score: totalScore,
    category,
    confidence,
    breakdown: {
      modelProbability: {
        score: modelScore !== null ? Number(modelScore.toFixed(1)) : null,
        max: weights.modelProbability,
        available: modelScore !== null,
      },
      runway: {
        score: runwayScore !== null ? Number(runwayScore.toFixed(1)) : null,
        max: weights.runway,
        available: runwayScore !== null,
      },
      kpiTrend: {
        score: kpiTrendScore !== null ? Number(kpiTrendScore.toFixed(1)) : null,
        max: weights.kpiTrend,
        available: kpiTrendScore !== null,
      },
      milestoneCompletion: {
        score: milestoneScore !== null ? Number(milestoneScore.toFixed(1)) : null,
        max: weights.milestoneCompletion,
        available: milestoneScore !== null,
      },
      mentorEngagement: {
        score: mentorScore !== null ? Number(mentorScore.toFixed(1)) : null,
        max: weights.mentorEngagement,
        available: mentorScore !== null,
      },
    },
    flags,
  };
}

module.exports = {
  HEALTH_CONFIG,
  computeHealthScore,
};
