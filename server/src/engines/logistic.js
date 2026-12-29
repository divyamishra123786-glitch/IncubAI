const { FEATURE_SPEC, extractFeatures } = require('./features');
const { mulberry32 } = require('./synthetic');
const { evaluateBinaryClassifier } = require('./metrics');
const { explainPrediction } = require('./explain');

const DATA_DISCLAIMER = 'Decision support only, not a guarantee of startup success.';

function sigmoid(z) {
  if (z >= 0) return 1 / (1 + Math.exp(-z));
  const ez = Math.exp(z);
  return ez / (1 + ez);
}

function shuffleInPlace(arr, rng) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

/**
 * Stratified deterministic train/test split (default 80/20).
 */
function stratifiedSplit(indices, labels, testRatio = 0.2, seed = 42) {
  const rng = mulberry32(seed);
  const pos = [];
  const neg = [];
  for (const idx of indices) {
    if (labels[idx] === 1) pos.push(idx);
    else neg.push(idx);
  }
  shuffleInPlace(pos, rng);
  shuffleInPlace(neg, rng);

  const posTestCount = Math.max(1, Math.round(pos.length * testRatio));
  const negTestCount = Math.max(1, Math.round(neg.length * testRatio));

  const testIndices = [...pos.slice(0, posTestCount), ...neg.slice(0, negTestCount)];
  const trainIndices = [...pos.slice(posTestCount), ...neg.slice(negTestCount)];

  shuffleInPlace(trainIndices, rng);
  shuffleInPlace(testIndices, rng);
  return { trainIndices, testIndices };
}

/**
 * Computes column-wise mean and standard deviation on training matrix X.
 */
function fitScaler(X) {
  const n = X.length;
  const d = X[0].length;
  const means = new Array(d).fill(0);
  const stds = new Array(d).fill(0);

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < d; j += 1) {
      means[j] += X[i][j];
    }
  }
  for (let j = 0; j < d; j += 1) {
    means[j] /= n;
  }

  for (let i = 0; i < n; i += 1) {
    for (let j = 0; j < d; j += 1) {
      const diff = X[i][j] - means[j];
      stds[j] += diff * diff;
    }
  }
  for (let j = 0; j < d; j += 1) {
    const s = Math.sqrt(stds[j] / n);
    stds[j] = s > 1e-12 ? s : 1;
  }

  return { means, stds };
}

function transformMatrix(X, scaler) {
  const { means, stds } = scaler;
  return X.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));
}

/**
 * Performs one full-batch gradient descent step for L2-regularized logistic regression.
 * Exposed for deterministic unit testing against hand-computed steps.
 */
function singleGradientStep({
  X,
  y,
  weights,
  intercept,
  learningRate = 0.1,
  lambda = 0.01,
  sampleWeights = null,
}) {
  const n = X.length;
  const d = weights.length;
  const gradW = new Array(d).fill(0);
  let gradB = 0;
  let totalWeight = 0;
  let dataLoss = 0;
  const eps = 1e-15;

  for (let i = 0; i < n; i += 1) {
    const sw = sampleWeights ? sampleWeights[i] : 1;
    totalWeight += sw;

    let z = intercept;
    for (let j = 0; j < d; j += 1) {
      z += weights[j] * X[i][j];
    }
    const p = sigmoid(z);
    const pClip = Math.min(1 - eps, Math.max(eps, p));
    dataLoss += -sw * (y[i] * Math.log(pClip) + (1 - y[i]) * Math.log(1 - pClip));

    const err = sw * (p - y[i]);
    gradB += err;
    for (let j = 0; j < d; j += 1) {
      gradW[j] += err * X[i][j];
    }
  }

  let l2Penalty = 0;
  const nextWeights = new Array(d);
  for (let j = 0; j < d; j += 1) {
    l2Penalty += weights[j] * weights[j];
    const regGrad = (lambda * weights[j]) / totalWeight;
    nextWeights[j] = weights[j] - learningRate * (gradW[j] / totalWeight + regGrad);
  }
  const nextIntercept = intercept - learningRate * (gradB / totalWeight);
  const loss = dataLoss / totalWeight + (lambda / (2 * totalWeight)) * l2Penalty;

  return {
    weights: nextWeights,
    intercept: nextIntercept,
    loss,
  };
}

/**
 * Trains an L2-regularized logistic regression model from scratch on labeled records.
 *
 * @param {Array<{ features: object, outcome: number }>} records
 * @param {{ seed?: number, lambda?: number, learningRate?: number, maxEpochs?: number, patience?: number, tol?: number, testRatio?: number, classWeighted?: boolean, dataSource?: 'synthetic'|'imported' }} [options]
 */
function trainLogisticModel(records, options = {}) {
  if (!Array.isArray(records) || records.length < 20) {
    throw new Error('At least 20 records are required to train the logistic regression model');
  }

  const seed = options.seed ?? 42;
  const lambda = options.lambda ?? 1.0;
  const learningRate = options.learningRate ?? 0.15;
  const maxEpochs = options.maxEpochs ?? 600;
  const patience = options.patience ?? 10;
  const tol = options.tol ?? 1e-6;
  const testRatio = options.testRatio ?? 0.2;
  const classWeighted = options.classWeighted !== false;
  const dataSource = options.dataSource || 'synthetic';

  // Compute training evaluation mean for imputation from records that have evaluations
  const evalVals = records
    .map((r) => Number(r.features && r.features.evaluationAverage))
    .filter((v) => Number.isFinite(v) && v > 0);
  const evaluationImputeMean =
    evalVals.length > 0 ? evalVals.reduce((a, b) => a + b, 0) / evalVals.length : 3.0;

  const rawX = records.map(
    (r) => extractFeatures(r.features, { evaluationImputeMean }).vector
  );
  const yAll = records.map((r) => (r.outcome === 1 ? 1 : 0));

  const allIndices = records.map((_, i) => i);
  const { trainIndices, testIndices } = stratifiedSplit(allIndices, yAll, testRatio, seed);

  const XTrainRaw = trainIndices.map((i) => rawX[i]);
  const yTrain = trainIndices.map((i) => yAll[i]);
  const XTestRaw = testIndices.map((i) => rawX[i]);
  const yTest = testIndices.map((i) => yAll[i]);

  const scaler = fitScaler(XTrainRaw);
  const XTrain = transformMatrix(XTrainRaw, scaler);
  const XTest = transformMatrix(XTestRaw, scaler);

  let sampleWeights = null;
  if (classWeighted) {
    const nPos = yTrain.filter((y) => y === 1).length;
    const nNeg = yTrain.length - nPos;
    const wPos = nPos > 0 ? yTrain.length / (2 * nPos) : 1;
    const wNeg = nNeg > 0 ? yTrain.length / (2 * nNeg) : 1;
    sampleWeights = yTrain.map((y) => (y === 1 ? wPos : wNeg));
  }

  const d = FEATURE_SPEC.length;
  let weights = new Array(d).fill(0);
  let intercept = 0;
  let prevLoss = Infinity;
  let stableCount = 0;
  let converged = false;
  let epochsRun = 0;
  let finalLoss = Infinity;

  for (let epoch = 1; epoch <= maxEpochs; epoch += 1) {
    const step = singleGradientStep({
      X: XTrain,
      y: yTrain,
      weights,
      intercept,
      learningRate,
      lambda,
      sampleWeights,
    });
    weights = step.weights;
    intercept = step.intercept;
    finalLoss = step.loss;
    epochsRun = epoch;

    if (Math.abs(prevLoss - finalLoss) < tol) {
      stableCount += 1;
      if (stableCount >= patience) {
        converged = true;
        break;
      }
    } else {
      stableCount = 0;
    }
    prevLoss = finalLoss;
  }

  const testProbs = XTest.map((row) => {
    let z = intercept;
    for (let j = 0; j < d; j += 1) z += weights[j] * row[j];
    return sigmoid(z);
  });

  const evalResult = evaluateBinaryClassifier(yTest, testProbs, 0.5);

  const importances = FEATURE_SPEC.map((spec, idx) => ({
    name: spec.name,
    label: spec.label,
    weight: Number(weights[idx].toFixed(6)),
    importance: Number(Math.abs(weights[idx]).toFixed(6)),
    direction: weights[idx] >= 0 ? 'positive' : 'negative',
  })).sort((a, b) => b.importance - a.importance);

  return {
    weights,
    intercept,
    scaler: {
      means: scaler.means,
      stds: scaler.stds,
      evaluationImputeMean: Number(evaluationImputeMean.toFixed(4)),
    },
    featureSpec: FEATURE_SPEC,
    metrics: {
      confusionMatrix: evalResult.confusionMatrix,
      accuracy: evalResult.accuracy,
      precision: evalResult.precision,
      recall: evalResult.recall,
      f1: evalResult.f1,
      rocAuc: evalResult.rocAuc,
      brierScore: evalResult.brierScore,
      logLoss: evalResult.logLoss,
      trainSize: yTrain.length,
      testSize: yTest.length,
    },
    calibrationBins: evalResult.calibrationBins,
    importances,
    hyperparameters: {
      seed,
      lambda,
      learningRate,
      maxEpochs,
      patience,
      tol,
      testRatio,
      classWeighted,
    },
    convergence: {
      epochsRun,
      converged,
      finalLoss: Number(finalLoss.toFixed(6)),
    },
    dataSource,
    disclaimer: `${DATA_DISCLAIMER} Data source: ${dataSource}.`,
  };
}

/**
 * Predicts success probability for a single startup using a trained model.
 */
function predict(model, input) {
  const explained = explainPrediction(model, input);
  const dataSource = model.dataSource || 'synthetic';
  return {
    probability: explained.probability,
    logit: explained.logit,
    dataSource,
    disclaimer: `${DATA_DISCLAIMER} Data source: ${dataSource}.`,
  };
}

module.exports = {
  trainLogisticModel,
  singleGradientStep,
  stratifiedSplit,
  fitScaler,
  transformMatrix,
  predict,
  explain: explainPrediction,
  evaluateBinaryClassifier,
};
