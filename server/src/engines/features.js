/**
 * Feature extraction specification shared by training, scoring, and explainability.
 * Protected attributes are explicitly excluded and never appear in FEATURE_SPEC.
 */

const FEATURE_SPEC = Object.freeze([
  {
    name: 'teamSize',
    label: 'Team size',
    transform: 'identity',
    clamp: [1, 200],
    missingRule: 'default_1',
    unit: 'members',
  },
  {
    name: 'founderExperienceYears',
    label: 'Founder experience',
    transform: 'identity',
    clamp: [0, 60],
    missingRule: 'default_0',
    unit: 'years',
  },
  {
    name: 'priorStartups',
    label: 'Prior startups',
    transform: 'identity',
    clamp: [0, 20],
    missingRule: 'default_0',
    unit: 'count',
  },
  {
    name: 'hasTechCofounder',
    label: 'Technical co-founder',
    transform: 'binary',
    clamp: [0, 1],
    missingRule: 'default_0',
  },
  {
    name: 'hasPrototype',
    label: 'Working prototype',
    transform: 'binary',
    clamp: [0, 1],
    missingRule: 'default_0',
  },
  {
    name: 'hasIP',
    label: 'Intellectual property',
    transform: 'binary',
    clamp: [0, 1],
    missingRule: 'default_0',
  },
  {
    name: 'logMonthlyRevenue',
    label: 'Monthly revenue (log)',
    transform: 'log1p',
    clamp: [0, 25],
    missingRule: 'default_0',
    unit: 'INR',
  },
  {
    name: 'logMonthlyBurn',
    label: 'Monthly burn (log)',
    transform: 'log1p',
    clamp: [0, 25],
    missingRule: 'default_0',
    unit: 'INR',
  },
  {
    name: 'logCashOnHand',
    label: 'Cash on hand (log)',
    transform: 'log1p',
    clamp: [0, 25],
    missingRule: 'default_0',
    unit: 'INR',
  },
  {
    name: 'runwayMonths',
    label: 'Financial runway',
    transform: 'ratio_capped_36',
    clamp: [0, 36],
    missingRule: 'burn_zero_is_36',
    unit: 'months',
  },
  {
    name: 'logCustomers',
    label: 'Customer count (log)',
    transform: 'log1p',
    clamp: [0, 21],
    missingRule: 'default_0',
    unit: 'customers',
  },
  {
    name: 'monthlyGrowthPct',
    label: 'Monthly growth rate',
    transform: 'identity',
    clamp: [-50, 200],
    missingRule: 'default_0',
    unit: '%',
  },
  {
    name: 'logMarketSize',
    label: 'Addressable market (log)',
    transform: 'log1p',
    clamp: [0, 19],
    missingRule: 'default_0',
    unit: 'Cr INR',
  },
  {
    name: 'evaluationAverage',
    label: 'Mentor evaluation average',
    transform: 'identity',
    clamp: [1, 5],
    missingRule: 'impute_training_mean',
    unit: '/5',
  },
  {
    name: 'missingEvaluation',
    label: 'Missing mentor evaluation',
    transform: 'binary',
    clamp: [0, 1],
    missingRule: 'set_1_when_missing',
  },
]);

const FEATURE_NAMES = Object.freeze(FEATURE_SPEC.map((f) => f.name));

function toFiniteNumber(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const num = Number(val);
  return Number.isFinite(num) ? num : fallback;
}

function clamp(val, min, max) {
  return Math.min(max, Math.max(min, val));
}

function toBool01(val) {
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'number') return val > 0 ? 1 : 0;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    return s === 'true' || s === '1' || s === 'yes' ? 1 : 0;
  }
  return 0;
}

/**
 * Extracts a deterministic numeric feature vector from a startup or historical record.
 * Never throws on missing, null, NaN, or extreme values.
 *
 * @param {object} input Raw startup or historical record object
 * @param {{ evaluationImputeMean?: number }} [options]
 * @returns {{ vector: number[], byName: Record<string, number>, rawSummary: Record<string, number> }}
 */
function extractFeatures(input, options = {}) {
  const src = input && typeof input === 'object' ? input : {};
  const imputeMean = clamp(toFiniteNumber(options.evaluationImputeMean, 3.0), 1, 5);

  const teamSize = clamp(toFiniteNumber(src.teamSize, 1), 1, 200);
  const founderExperienceYears = clamp(toFiniteNumber(src.founderExperienceYears, 0), 0, 60);
  const priorStartups = clamp(toFiniteNumber(src.priorStartups, 0), 0, 20);
  const hasTechCofounder = toBool01(src.hasTechCofounder);
  const hasPrototype = toBool01(src.hasPrototype);
  const hasIP = toBool01(src.hasIP);

  const monthlyRevenueINR = Math.max(0, toFiniteNumber(src.monthlyRevenueINR, 0));
  const monthlyBurnINR = Math.max(0, toFiniteNumber(src.monthlyBurnINR, 0));
  const cashOnHandINR = Math.max(0, toFiniteNumber(src.cashOnHandINR, 0));
  const customers = Math.max(0, toFiniteNumber(src.customers, 0));
  const monthlyGrowthPct = clamp(toFiniteNumber(src.monthlyGrowthPct, 0), -50, 200);
  const marketSizeCroresINR = Math.max(0, toFiniteNumber(src.marketSizeCroresINR, 0));

  const logMonthlyRevenue = clamp(Math.log1p(monthlyRevenueINR), 0, 25);
  const logMonthlyBurn = clamp(Math.log1p(monthlyBurnINR), 0, 25);
  const logCashOnHand = clamp(Math.log1p(cashOnHandINR), 0, 25);
  const runwayMonths =
    monthlyBurnINR <= 0 ? 36 : clamp(cashOnHandINR / monthlyBurnINR, 0, 36);
  const logCustomers = clamp(Math.log1p(customers), 0, 21);
  const logMarketSize = clamp(Math.log1p(marketSizeCroresINR), 0, 19);

  const rawEval = src.evaluationAverage;
  const parsedEval =
    rawEval === null || rawEval === undefined || rawEval === '' ? NaN : Number(rawEval);
  const isEvalMissing = !Number.isFinite(parsedEval) || parsedEval <= 0;
  const evaluationAverage = isEvalMissing ? imputeMean : clamp(parsedEval, 1, 5);
  const missingEvaluation = isEvalMissing ? 1 : 0;

  const byName = {
    teamSize,
    founderExperienceYears,
    priorStartups,
    hasTechCofounder,
    hasPrototype,
    hasIP,
    logMonthlyRevenue,
    logMonthlyBurn,
    logCashOnHand,
    runwayMonths,
    logCustomers,
    monthlyGrowthPct,
    logMarketSize,
    evaluationAverage,
    missingEvaluation,
  };

  const vector = FEATURE_NAMES.map((name) => byName[name]);

  const rawSummary = {
    teamSize,
    founderExperienceYears,
    priorStartups,
    hasTechCofounder,
    hasPrototype,
    hasIP,
    monthlyRevenueINR,
    monthlyBurnINR,
    cashOnHandINR,
    runwayMonths,
    customers,
    monthlyGrowthPct,
    marketSizeCroresINR,
    evaluationAverage,
    missingEvaluation,
  };

  return { vector, byName, rawSummary };
}

module.exports = {
  FEATURE_SPEC,
  FEATURE_NAMES,
  extractFeatures,
  clamp,
  toFiniteNumber,
};
