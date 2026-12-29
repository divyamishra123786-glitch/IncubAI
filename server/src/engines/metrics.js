/**
 * Pure classification & calibration metrics for binary probabilistic models.
 */

function computeConfusionMatrix(yTrue, yProb, threshold = 0.5) {
  let tp = 0;
  let fp = 0;
  let tn = 0;
  let fn = 0;
  for (let i = 0; i < yTrue.length; i += 1) {
    const pred = yProb[i] >= threshold ? 1 : 0;
    const actual = yTrue[i];
    if (actual === 1 && pred === 1) tp += 1;
    else if (actual === 0 && pred === 1) fp += 1;
    else if (actual === 0 && pred === 0) tn += 1;
    else fn += 1;
  }
  return { tp, fp, tn, fn };
}

/**
 * Exact rank-based ROC AUC with average-rank tie handling.
 *
 * @param {number[]} yTrue Binary 0/1 labels
 * @param {number[]} yProb Predicted probabilities
 * @returns {number} ROC AUC in [0, 1] (0.5 if only one class present)
 */
function computeRocAuc(yTrue, yProb) {
  const n = yTrue.length;
  let nPos = 0;
  let nNeg = 0;
  for (let i = 0; i < n; i += 1) {
    if (yTrue[i] === 1) nPos += 1;
    else nNeg += 1;
  }
  if (nPos === 0 || nNeg === 0) return 0.5;

  const indexed = yProb.map((p, idx) => ({ p, y: yTrue[idx] }));
  indexed.sort((a, b) => a.p - b.p);

  let rankSumPos = 0;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && indexed[j + 1].p === indexed[i].p) {
      j += 1;
    }
    // 1-based average rank for tied group [i..j]
    const avgRank = (i + 1 + (j + 1)) / 2;
    for (let k = i; k <= j; k += 1) {
      if (indexed[k].y === 1) {
        rankSumPos += avgRank;
      }
    }
    i = j + 1;
  }

  return (rankSumPos - (nPos * (nPos + 1)) / 2) / (nPos * nNeg);
}

function computeBrierScore(yTrue, yProb) {
  if (yTrue.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < yTrue.length; i += 1) {
    const diff = yProb[i] - yTrue[i];
    sum += diff * diff;
  }
  return sum / yTrue.length;
}

function computeLogLoss(yTrue, yProb) {
  if (yTrue.length === 0) return 0;
  const eps = 1e-15;
  let sum = 0;
  for (let i = 0; i < yTrue.length; i += 1) {
    const p = Math.min(1 - eps, Math.max(eps, yProb[i]));
    sum += yTrue[i] * Math.log(p) + (1 - yTrue[i]) * Math.log(1 - p);
  }
  return -sum / yTrue.length;
}

/**
 * Computes 10-bin calibration table over [0, 1].
 */
function computeCalibrationBins(yTrue, yProb, numBins = 10) {
  const bins = Array.from({ length: numBins }, (_, idx) => ({
    binIndex: idx,
    lower: Number((idx / numBins).toFixed(2)),
    upper: Number(((idx + 1) / numBins).toFixed(2)),
    count: 0,
    sumPred: 0,
    sumActual: 0,
  }));

  for (let i = 0; i < yTrue.length; i += 1) {
    const p = Math.min(1, Math.max(0, yProb[i]));
    const idx = Math.min(numBins - 1, Math.floor(p * numBins));
    bins[idx].count += 1;
    bins[idx].sumPred += p;
    bins[idx].sumActual += yTrue[i];
  }

  return bins.map((b) => ({
    binIndex: b.binIndex,
    lower: b.lower,
    upper: b.upper,
    count: b.count,
    meanPredicted: b.count > 0 ? Number((b.sumPred / b.count).toFixed(4)) : null,
    empiricalRate: b.count > 0 ? Number((b.sumActual / b.count).toFixed(4)) : null,
  }));
}

function evaluateBinaryClassifier(yTrue, yProb, threshold = 0.5) {
  const confusionMatrix = computeConfusionMatrix(yTrue, yProb, threshold);
  const { tp, fp, tn, fn } = confusionMatrix;
  const total = tp + fp + tn + fn;
  const accuracy = total > 0 ? (tp + tn) / total : 0;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

  return {
    confusionMatrix,
    accuracy: Number(accuracy.toFixed(4)),
    precision: Number(precision.toFixed(4)),
    recall: Number(recall.toFixed(4)),
    f1: Number(f1.toFixed(4)),
    rocAuc: Number(computeRocAuc(yTrue, yProb).toFixed(4)),
    brierScore: Number(computeBrierScore(yTrue, yProb).toFixed(4)),
    logLoss: Number(computeLogLoss(yTrue, yProb).toFixed(4)),
    calibrationBins: computeCalibrationBins(yTrue, yProb, 10),
  };
}

module.exports = {
  computeConfusionMatrix,
  computeRocAuc,
  computeBrierScore,
  computeLogLoss,
  computeCalibrationBins,
  evaluateBinaryClassifier,
};
