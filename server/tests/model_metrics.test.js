const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { FEATURE_SPEC, extractFeatures } = require('../src/engines/features');
const { generateSyntheticDataset } = require('../src/engines/synthetic');
const {
  trainLogisticModel,
  singleGradientStep,
  predict,
  explain,
} = require('../src/engines/logistic');
const {
  computeConfusionMatrix,
  computeRocAuc,
  computeBrierScore,
  computeCalibrationBins,
  evaluateBinaryClassifier,
} = require('../src/engines/metrics');

describe('Features, Synthetic Generator, Logistic Regression, Metrics & Explanations', () => {
  describe('Feature extraction', () => {
    it('never throws on missing, null, NaN, Infinity, or odd inputs', () => {
      const res = extractFeatures({
        teamSize: null,
        founderExperienceYears: 'not-a-number',
        monthlyRevenueINR: -500,
        monthlyBurnINR: 0,
        cashOnHandINR: 100000,
        monthlyGrowthPct: 9999,
        evaluationAverage: undefined,
      });
      assert.equal(res.vector.length, FEATURE_SPEC.length);
      assert.equal(res.byName.teamSize, 1);
      assert.equal(res.byName.runwayMonths, 36); // burn = 0 => 36
      assert.equal(res.byName.monthlyGrowthPct, 200); // clamped
      assert.equal(res.byName.missingEvaluation, 1);
      assert.equal(res.byName.evaluationAverage, 3.0);
    });

    it('imputes custom training mean when evaluation is missing', () => {
      const res = extractFeatures({}, { evaluationImputeMean: 3.75 });
      assert.equal(res.byName.evaluationAverage, 3.75);
      assert.equal(res.byName.missingEvaluation, 1);
    });
  });

  describe('Synthetic dataset generator', () => {
    it('is deterministic for a given seed and produces 800 records', () => {
      const a = generateSyntheticDataset({ count: 800, seed: 123 });
      const b = generateSyntheticDataset({ count: 800, seed: 123 });
      const c = generateSyntheticDataset({ count: 800, seed: 456 });

      assert.equal(a.records.length, 800);
      assert.equal(a.datasetHash, b.datasetHash);
      assert.notEqual(a.datasetHash, c.datasetHash);
      assert.equal(a.dataSource, 'synthetic');
    });
  });

  describe('Metrics & calibration', () => {
    it('matches hand-computed confusion matrix, F1, and Brier score', () => {
      const yTrue = [1, 1, 0, 0];
      const yProb = [0.9, 0.4, 0.7, 0.2];
      // Predictions at 0.5: [1, 0, 1, 0] -> TP=1, FN=1, FP=1, TN=1
      const cm = computeConfusionMatrix(yTrue, yProb, 0.5);
      assert.deepEqual(cm, { tp: 1, fp: 1, tn: 1, fn: 1 });

      const metrics = evaluateBinaryClassifier(yTrue, yProb, 0.5);
      assert.equal(metrics.accuracy, 0.5);
      assert.equal(metrics.precision, 0.5);
      assert.equal(metrics.recall, 0.5);
      assert.equal(metrics.f1, 0.5);

      // Brier = ((0.9-1)^2 + (0.4-1)^2 + (0.7-0)^2 + (0.2-0)^2) / 4
      //       = (0.01 + 0.36 + 0.49 + 0.04) / 4 = 0.90 / 4 = 0.225
      assert.ok(Math.abs(computeBrierScore(yTrue, yProb) - 0.225) < 1e-9);
    });

    it('computes exact rank-based ROC AUC with ties', () => {
      // yTrue = [0, 1, 0, 1], yProb = [0.2, 0.5, 0.5, 0.8]
      // Sorted: (0.2, y=0 rank 1), (0.5, y=1 rank 2.5), (0.5, y=0 rank 2.5), (0.8, y=1 rank 4)
      // rankSumPos = 2.5 + 4 = 6.5; U = 6.5 - 2*3/2 = 3.5; AUC = 3.5 / (2*2) = 0.875
      const auc = computeRocAuc([0, 1, 0, 1], [0.2, 0.5, 0.5, 0.8]);
      assert.ok(Math.abs(auc - 0.875) < 1e-9);
    });

    it('calibration bin counts sum to total samples', () => {
      const yTrue = [0, 1, 0, 1, 1, 0, 1, 0, 0, 1];
      const yProb = [0.05, 0.95, 0.15, 0.85, 0.55, 0.45, 0.72, 0.22, 0.33, 0.66];
      const bins = computeCalibrationBins(yTrue, yProb, 10);
      assert.equal(bins.length, 10);
      const total = bins.reduce((acc, b) => acc + b.count, 0);
      assert.equal(total, yTrue.length);
    });
  });

  describe('Logistic regression trainer & explanations', () => {
    it('matches a hand-computed single gradient step', () => {
      // 2 samples, 1 feature: X = [[1], [-1]], y = [1, 0], w = [0], b = 0, lr = 0.5, lambda = 0.2
      // For w=0, b=0: p = [0.5, 0.5]
      // err = [0.5 - 1, 0.5 - 0] = [-0.5, 0.5]
      // gradB = (-0.5 + 0.5) / 2 = 0 -> b_next = 0
      // gradW_data = (-0.5*1 + 0.5*(-1)) / 2 = -0.5
      // gradW_reg = (0.2 * 0) / 2 = 0
      // w_next = 0 - 0.5 * (-0.5) = 0.25
      const step = singleGradientStep({
        X: [[1], [-1]],
        y: [1, 0],
        weights: [0],
        intercept: 0,
        learningRate: 0.5,
        lambda: 0.2,
      });
      assert.ok(Math.abs(step.weights[0] - 0.25) < 1e-12);
      assert.ok(Math.abs(step.intercept - 0) < 1e-12);
    });

    it('learns a linearly separable dataset with ROC AUC > 0.95', () => {
      const records = [];
      for (let i = 0; i < 200; i += 1) {
        const isGood = i % 2 === 0;
        records.push({
          outcome: isGood ? 1 : 0,
          features: {
            teamSize: isGood ? 8 : 2,
            founderExperienceYears: isGood ? 10 : 1,
            priorStartups: isGood ? 2 : 0,
            hasTechCofounder: isGood ? 1 : 0,
            hasPrototype: isGood ? 1 : 0,
            hasIP: isGood ? 1 : 0,
            monthlyRevenueINR: isGood ? 500000 : 0,
            monthlyBurnINR: isGood ? 200000 : 300000,
            cashOnHandINR: isGood ? 4000000 : 300000,
            customers: isGood ? 120 : 2,
            monthlyGrowthPct: isGood ? 35 : -5,
            marketSizeCroresINR: isGood ? 5000 : 50,
            evaluationAverage: isGood ? 4.5 : 2.0,
          },
        });
      }

      const model = trainLogisticModel(records, { seed: 7, lambda: 0.5 });
      assert.ok(model.metrics.rocAuc > 0.95, `Expected AUC > 0.95, got ${model.metrics.rocAuc}`);
      assert.ok(model.convergence.epochsRun > 0);
    });

    it('trains on 800 synthetic records and explanations sum to the logit', () => {
      const { records } = generateSyntheticDataset({ count: 800, seed: 42 });
      const model = trainLogisticModel(records, { seed: 42, dataSource: 'synthetic' });

      assert.ok(model.metrics.rocAuc > 0.75);
      const sample = records[0].features;
      const pred = predict(model, sample);
      const exp = explain(model, sample);

      assert.equal(pred.dataSource, 'synthetic');
      assert.ok(pred.disclaimer.includes('synthetic'));
      assert.equal(pred.probability, exp.probability);

      const sumContrib = exp.contributions.reduce((s, c) => s + c.contribution, 0);
      assert.ok(Math.abs(exp.intercept + sumContrib - exp.logit) < 1e-4);
      assert.ok(exp.topHelpful.length <= 3);
      assert.ok(exp.topHarmful.length <= 3);
    });
  });
});
