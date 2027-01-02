const { STAGE_RANKS } = require('../models/FundingOpportunity');

/**
 * Pure rule-based funding opportunity filter and deterministic ranker.
 * Formula: Match = 35*C + 25*S + 25*A + 15*D (0 to 100), not a funding probability.
 *
 * @param {{
 *   startup: { sector: string, stage: string, fundingRequestedINR: number, score?: number },
 *   opportunities: Array<object>,
 *   appliedIds?: Set<string>,
 *   now?: Date
 * }} params
 */
function recommendOpportunities({ startup, opportunities, appliedIds = new Set(), now = new Date() }) {
  const stageRank = STAGE_RANKS[startup.stage] || 1;
  const reqAmt = Math.max(0, Number(startup.fundingRequestedINR) || 0);
  const startupScore = typeof startup.score === 'number' ? startup.score : 0;
  const nowMs = now.getTime();

  const eligible = [];

  for (const opp of opportunities) {
    const oppId = String(opp._id || opp.id);
    if (opp.status !== 'open') continue;

    const opensMs = new Date(opp.opensAt).getTime();
    const deadlineMs = new Date(opp.deadline).getTime();
    if (nowMs < opensMs || nowMs >= deadlineMs) continue;

    if (opp.sector && opp.sector !== startup.sector) continue;
    if (stageRank < opp.minStageRank || stageRank > opp.maxStageRank) continue;
    if (reqAmt < opp.minAmountINR || reqAmt > opp.maxAmountINR) continue;
    if (startupScore < (opp.minScore || 0)) continue;
    if (appliedIds.has(oppId)) continue;

    const C = opp.sector ? 1 : 0.5;
    const S = 1 / Math.max(1, opp.maxStageRank - opp.minStageRank + 1);

    const mid = (opp.minAmountINR + opp.maxAmountINR) / 2;
    const halfWidth = (opp.maxAmountINR - opp.minAmountINR) / 2;
    const A = halfWidth <= 0 ? 1 : Math.max(0, 1 - 0.5 * (Math.abs(reqAmt - mid) / halfWidth));

    const daysLeft = Math.max(0, (deadlineMs - nowMs) / (1000 * 60 * 60 * 24));
    const D = Math.min(daysLeft / 30, 1);

    const matchScore = Number((35 * C + 25 * S + 25 * A + 15 * D).toFixed(2));
    eligible.push({ opportunity: opp, matchScore });
  }

  eligible.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    const dDiff = new Date(a.opportunity.deadline).getTime() - new Date(b.opportunity.deadline).getTime();
    if (dDiff !== 0) return dDiff;
    return String(a.opportunity._id || a.opportunity.id).localeCompare(
      String(b.opportunity._id || b.opportunity.id)
    );
  });

  return eligible;
}

module.exports = { recommendOpportunities };
