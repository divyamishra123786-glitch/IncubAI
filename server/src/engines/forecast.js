const { mulberry32, sampleNormal } = require('./synthetic');
const { clamp } = require('./features');

function meanAndStd(values) {
  if (values.length === 0) return { mean: 0, std: 0 };
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance =
    values.reduce((acc, v) => acc + (v - mean) * (v - mean), 0) / values.length;
  return { mean, std: Math.sqrt(variance) };
}

function quantile(sorted, q) {
  if (sorted.length === 0) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function formatRunway(val, horizon) {
  return val > horizon ? '>24' : Number(val.toFixed(1));
}

/**
 * Monte Carlo financial runway forecast over a 24-month horizon.
 *
 * @param {Array<{ month: string, revenueINR: number, burnINR: number, cashINR: number }>} history Sorted oldest to newest
 * @param {{ simulations?: number, horizonMonths?: number, seed?: number }} [options]
 */
function forecastRunway(history, options = {}) {
  if (!Array.isArray(history) || history.length < 3) {
    const err = new Error('At least 3 months of KPI history are required for Monte Carlo forecasting');
    err.code = 'INSUFFICIENT_HISTORY';
    throw err;
  }

  const simulations = options.simulations ?? 5000;
  const horizonMonths = options.horizonMonths ?? 24;
  const seed = options.seed ?? 42;
  const rng = mulberry32(seed);

  const revLogReturns = [];
  const burnLogReturns = [];

  for (let i = 1; i < history.length; i += 1) {
    const prevRev = Math.max(0, Number(history[i - 1].revenueINR) || 0);
    const currRev = Math.max(0, Number(history[i].revenueINR) || 0);
    const revLr = clamp(Math.log((currRev + 1) / (prevRev + 1)), -0.5, 0.5);
    revLogReturns.push(revLr);

    const prevBurn = Math.max(0, Number(history[i - 1].burnINR) || 0);
    const currBurn = Math.max(0, Number(history[i].burnINR) || 0);
    const burnLr = clamp(Math.log((currBurn + 1) / (prevBurn + 1)), -0.2, 0.25);
    burnLogReturns.push(burnLr);
  }

  const revStats = meanAndStd(revLogReturns);
  const burnStats = meanAndStd(burnLogReturns);

  const revMean = clamp(revStats.mean, -0.35, 0.35);
  const revStd = clamp(revStats.std, 0.02, 0.4);
  const burnMean = clamp(burnStats.mean, -0.15, 0.15);
  const burnStd = clamp(burnStats.std, 0.01, 0.2);

  const latest = history[history.length - 1];
  const startRev = clamp(Number(latest.revenueINR) || 0, 0, 1e12);
  const startBurn = clamp(Number(latest.burnINR) || 0, 0, 1e12);
  const startCash = clamp(Number(latest.cashINR) || 0, 0, 1e12);

  const runways = new Array(simulations);
  const cashByMonth = Array.from({ length: horizonMonths }, () => new Array(simulations));
  const revByMonth = Array.from({ length: horizonMonths }, () => new Array(simulations));
  const burnByMonth = Array.from({ length: horizonMonths }, () => new Array(simulations));

  let survive6 = 0;
  let survive12 = 0;

  for (let s = 0; s < simulations; s += 1) {
    let rev = startRev;
    let burn = startBurn;
    let cash = startCash;
    let runway = horizonMonths + 1;
    let depleted = cash <= 0;
    if (depleted) runway = 0;

    for (let m = 0; m < horizonMonths; m += 1) {
      if (!depleted) {
        rev = clamp(rev * Math.exp(revMean + revStd * sampleNormal(rng)), 0, 1e12);
        burn = clamp(burn * Math.exp(burnMean + burnStd * sampleNormal(rng)), 0, 1e12);
        const prevCash = cash;
        cash = prevCash + rev - burn;

        if (cash <= 0) {
          const netOutflow = Math.max(1, burn - rev);
          const frac = clamp(prevCash / netOutflow, 0, 1);
          runway = m + frac;
          cash = 0;
          depleted = true;
        }
      }

      cashByMonth[m][s] = cash;
      revByMonth[m][s] = rev;
      burnByMonth[m][s] = burn;
    }

    runways[s] = runway;
    if (runway >= 6) survive6 += 1;
    if (runway >= 12) survive12 += 1;
  }

  runways.sort((a, b) => a - b);
  const p10Val = quantile(runways, 0.1);
  const p50Val = quantile(runways, 0.5);
  const p90Val = quantile(runways, 0.9);

  const monthlyBands = [];
  for (let m = 0; m < horizonMonths; m += 1) {
    const cArr = cashByMonth[m].sort((a, b) => a - b);
    const rArr = revByMonth[m].sort((a, b) => a - b);
    const bArr = burnByMonth[m].sort((a, b) => a - b);
    monthlyBands.push({
      monthIndex: m + 1,
      p10Cash: Math.round(quantile(cArr, 0.1)),
      p50Cash: Math.round(quantile(cArr, 0.5)),
      p90Cash: Math.round(quantile(cArr, 0.9)),
      p50Revenue: Math.round(quantile(rArr, 0.5)),
      p50Burn: Math.round(quantile(bArr, 0.5)),
    });
  }

  return {
    simulations,
    horizonMonths,
    seed,
    estimatedParams: {
      revenueMoMMeanLogReturn: Number(revMean.toFixed(4)),
      revenueMoMStdLogReturn: Number(revStd.toFixed(4)),
      burnMoMMeanLogReturn: Number(burnMean.toFixed(4)),
      burnMoMStdLogReturn: Number(burnStd.toFixed(4)),
    },
    p10Months: Number(Math.min(horizonMonths + 1, p10Val).toFixed(1)),
    p50Months: Number(Math.min(horizonMonths + 1, p50Val).toFixed(1)),
    p90Months: Number(Math.min(horizonMonths + 1, p90Val).toFixed(1)),
    runwayP10: formatRunway(p10Val, horizonMonths),
    runwayP50: formatRunway(p50Val, horizonMonths),
    runwayP90: formatRunway(p90Val, horizonMonths),
    probSurvive6Months: Number((survive6 / simulations).toFixed(4)),
    probSurvive12Months: Number((survive12 / simulations).toFixed(4)),
    monthlyBands,
  };
}

module.exports = {
  forecastRunway,
};
