const { FEATURE_SPEC, extractFeatures } = require('./features');

function formatValueForExplanation(spec, rawSummary) {
  const val = rawSummary[spec.name];
  if (spec.transform === 'binary') {
    if (spec.name === 'missingEvaluation') {
      return val === 1 ? 'missing' : 'present';
    }
    return val === 1 ? 'present' : 'absent';
  }
  if (spec.name === 'logMonthlyRevenue') {
    return `INR ${Math.round(rawSummary.monthlyRevenueINR).toLocaleString('en-IN')}`;
  }
  if (spec.name === 'logMonthlyBurn') {
    return `INR ${Math.round(rawSummary.monthlyBurnINR).toLocaleString('en-IN')}`;
  }
  if (spec.name === 'logCashOnHand') {
    return `INR ${Math.round(rawSummary.cashOnHandINR).toLocaleString('en-IN')}`;
  }
  if (spec.name === 'logCustomers') {
    return `${Math.round(rawSummary.customers)} customers`;
  }
  if (spec.name === 'logMarketSize') {
    return `${Math.round(rawSummary.marketSizeCroresINR)} Cr INR`;
  }
  if (spec.name === 'runwayMonths') {
    return `${Number(rawSummary.runwayMonths.toFixed(1))} months`;
  }
  if (spec.name === 'monthlyGrowthPct') {
    return `${Number(rawSummary.monthlyGrowthPct.toFixed(1))}%`;
  }
  if (spec.name === 'evaluationAverage') {
    return `${Number(rawSummary.evaluationAverage.toFixed(2))}/5`;
  }
  return spec.unit ? `${Number(val.toFixed(1))} ${spec.unit}` : `${val}`;
}

/**
 * Explains a logistic regression prediction in log-odds contributions
 * and returns top 3 helpful and top 3 harmful factors in plain language.
 *
 * @param {object} model Trained ModelVersion-like object
 * @param {object} input Startup or feature record
 * @returns {{
 *   probability: number,
 *   logit: number,
 *   intercept: number,
 *   contributions: Array<{ name: string, label: string, contribution: number, standardizedValue: number, displayValue: string }>,
 *   topHelpful: Array<{ name: string, label: string, contribution: number, text: string }>,
 *   topHarmful: Array<{ name: string, label: string, contribution: number, text: string }>
 * }}
 */
function explainPrediction(model, input) {
  const imputeMean = model.scaler && model.scaler.evaluationImputeMean
    ? model.scaler.evaluationImputeMean
    : 3.0;
  const { vector, rawSummary } = extractFeatures(input, { evaluationImputeMean: imputeMean });
  const { means, stds } = model.scaler;
  const weights = model.weights;
  const intercept = model.intercept;

  let logit = intercept;
  const contributions = [];

  for (let j = 0; j < FEATURE_SPEC.length; j += 1) {
    const spec = FEATURE_SPEC[j];
    const std = stds[j] > 1e-12 ? stds[j] : 1;
    const z = (vector[j] - means[j]) / std;
    const contribution = weights[j] * z;
    logit += contribution;

    const displayValue = formatValueForExplanation(spec, rawSummary);
    contributions.push({
      name: spec.name,
      label: spec.label,
      contribution,
      standardizedValue: z,
      displayValue,
    });
  }

  const probability =
    logit >= 0 ? 1 / (1 + Math.exp(-logit)) : Math.exp(logit) / (1 + Math.exp(logit));

  const topHelpful = contributions
    .filter((c) => c.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)
    .slice(0, 3)
    .map((c) => ({
      name: c.name,
      label: c.label,
      contribution: Number(c.contribution.toFixed(4)),
      text: `${c.label} (${c.displayValue}) raises the estimate`,
    }));

  const topHarmful = contributions
    .filter((c) => c.contribution < 0)
    .sort((a, b) => a.contribution - b.contribution)
    .slice(0, 3)
    .map((c) => ({
      name: c.name,
      label: c.label,
      contribution: Number(c.contribution.toFixed(4)),
      text: `${c.label} (${c.displayValue}) lowers the estimate`,
    }));

  return {
    probability: Number(probability.toFixed(4)),
    logit: Number(logit.toFixed(6)),
    intercept,
    contributions,
    topHelpful,
    topHarmful,
  };
}

module.exports = { explainPrediction };
