const crypto = require('crypto');
const { extractFeatures } = require('./features');

/**
 * Deterministic 32-bit PRNG (Mulberry32).
 *
 * @param {number} seed
 * @returns {() => number} Uniform [0, 1) generator
 */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Samples standard normal N(0, 1) using Box-Muller transform.
 *
 * @param {() => number} rng
 * @returns {number}
 */
function sampleNormal(rng) {
  const u1 = Math.max(1e-12, rng());
  const u2 = rng();
  return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
}

function sigmoid(z) {
  if (z >= 0) {
    return 1 / (1 + Math.exp(-z));
  }
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

/**
 * Generates a reproducible synthetic historical dataset of startup outcomes.
 * Outcome 1 = reached sustainable revenue or follow-on funding within 18 months.
 *
 * @param {{ count?: number, seed?: number }} [options]
 * @returns {{ records: Array<{ features: object, outcome: number, source: 'synthetic' }>, datasetHash: string, seed: number, count: number, dataSource: 'synthetic' }}
 */
function generateSyntheticDataset({ count = 800, seed = 42 } = {}) {
  const rng = mulberry32(seed);
  const records = [];

  for (let i = 0; i < count; i += 1) {
    const latentQuality = sampleNormal(rng);

    const teamSize = Math.max(
      1,
      Math.min(40, Math.round(2.5 + Math.exp(0.7 + 0.35 * latentQuality + 0.4 * sampleNormal(rng))))
    );
    const founderExperienceYears = Math.max(
      0,
      Math.min(35, Number((4.5 + 2.2 * latentQuality + 2.8 * sampleNormal(rng)).toFixed(1)))
    );
    const priorStartups = Math.max(
      0,
      Math.min(5, Math.floor(Math.max(0, 0.5 + 0.45 * latentQuality + 0.7 * sampleNormal(rng))))
    );

    const hasTechCofounder = rng() < sigmoid(0.5 + 0.8 * latentQuality) ? 1 : 0;
    const hasPrototype = rng() < sigmoid(0.4 + 0.9 * latentQuality) ? 1 : 0;
    const hasIP = rng() < sigmoid(-0.6 + 0.7 * latentQuality) ? 1 : 0;

    const monthlyBurnINR = Math.round(
      Math.max(40000, teamSize * 45000 * Math.exp(0.25 * sampleNormal(rng)))
    );

    const hasRevenue = rng() < sigmoid(0.1 + 1.0 * latentQuality);
    const monthlyRevenueINR = hasRevenue
      ? Math.round(Math.exp(10.8 + 1.15 * latentQuality + 0.8 * sampleNormal(rng)))
      : 0;

    const targetRunway = Math.max(
      1.5,
      Math.min(30, 8.5 + 4.2 * latentQuality + 3.5 * sampleNormal(rng))
    );
    const cashOnHandINR = Math.round(monthlyBurnINR * targetRunway);

    const customers = hasRevenue
      ? Math.max(1, Math.round(Math.exp(2.2 + 1.0 * latentQuality + 0.9 * sampleNormal(rng))))
      : Math.max(0, Math.round(Math.max(0, 2 + 2 * sampleNormal(rng))));

    const monthlyGrowthPct = Number(
      Math.max(-30, Math.min(180, 10 + 14 * latentQuality + 12 * sampleNormal(rng))).toFixed(1)
    );

    const marketSizeCroresINR = Math.round(
      Math.exp(5.5 + 0.6 * latentQuality + 0.9 * sampleNormal(rng))
    );

    const evalMissing = rng() < 0.12;
    const evaluationAverage = evalMissing
      ? null
      : Number(
          Math.max(1, Math.min(5, 3.1 + 0.75 * latentQuality + 0.45 * sampleNormal(rng))).toFixed(2)
        );

    const rawRecord = {
      teamSize,
      founderExperienceYears,
      priorStartups,
      hasTechCofounder,
      hasPrototype,
      hasIP,
      monthlyRevenueINR,
      monthlyBurnINR,
      cashOnHandINR,
      customers,
      monthlyGrowthPct,
      marketSizeCroresINR,
      evaluationAverage,
    };

    const { byName } = extractFeatures(rawRecord);

    // Hidden logistic ground-truth process + irreducible noise
    const logit =
      -2.1 +
      0.08 * Math.min(byName.teamSize, 15) +
      0.07 * byName.founderExperienceYears +
      0.22 * byName.priorStartups +
      0.55 * byName.hasTechCofounder +
      0.65 * byName.hasPrototype +
      0.35 * byName.hasIP +
      0.14 * byName.logMonthlyRevenue -
      0.08 * byName.logMonthlyBurn +
      0.12 * Math.min(byName.runwayMonths, 24) +
      0.12 * byName.logCustomers +
      0.018 * byName.monthlyGrowthPct +
      0.09 * byName.logMarketSize +
      0.65 * (byName.evaluationAverage - 3.0) -
      0.25 * byName.missingEvaluation +
      0.45 * sampleNormal(rng);

    const outcome = rng() < sigmoid(logit) ? 1 : 0;

    records.push({
      features: rawRecord,
      outcome,
      source: 'synthetic',
    });
  }

  const datasetHash = crypto
    .createHash('sha256')
    .update(JSON.stringify(records))
    .digest('hex')
    .slice(0, 16);

  return {
    records,
    datasetHash,
    seed,
    count: records.length,
    dataSource: 'synthetic',
  };
}

module.exports = {
  mulberry32,
  sampleNormal,
  generateSyntheticDataset,
};
