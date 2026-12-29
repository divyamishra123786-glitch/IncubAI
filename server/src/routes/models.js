const crypto = require('crypto');
const express = require('express');
const { z } = require('zod');
const { ModelVersion } = require('../models/ModelVersion');
const { HistoricalRecord } = require('../models/HistoricalRecord');
const { Startup } = require('../models/Startup');
const { Evaluation } = require('../models/Evaluation');
const { AuditLog } = require('../models/AuditLog');
const { generateSyntheticDataset } = require('../engines/synthetic');
const { trainLogisticModel, explain } = require('../engines/logistic');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { objectIdSchema, reasonSchema, safeString } = require('../schemas/common');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();

const trainModelSchema = z
  .object({
    name: safeString({ min: 2, max: 120 }).optional(),
    seed: z.number().int().min(1).max(2147483647).default(42),
    lambda: z.number().min(0).max(100).default(1.0),
    source: z.enum(['synthetic', 'imported']).default('synthetic'),
  })
  .strict();

const activateSchema = z
  .object({
    reason: reasonSchema,
  })
  .strict();

const idParamSchema = z.object({ id: objectIdSchema });

router.get('/models', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const models = await ModelVersion.find().sort({ trainedAt: -1 }).lean();
    return res.json({ models });
  } catch (err) {
    return next(err);
  }
});

router.get('/models/active', requireAuth, requireRole('admin'), async (_req, res, next) => {
  try {
    const model = await ModelVersion.findOne({ isActive: true }).lean();
    if (!model) {
      return next(notFound('No active model version found', 'NO_ACTIVE_MODEL'));
    }
    return res.json({ model });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/models/train',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ body: trainModelSchema }),
  async (req, res, next) => {
    try {
      const { seed, lambda, source, name } = req.body;
      let records;
      let datasetHash;

      if (source === 'synthetic') {
        const syn = generateSyntheticDataset({ count: 800, seed });
        records = syn.records;
        datasetHash = syn.datasetHash;
      } else {
        const imported = await HistoricalRecord.find({ source: 'imported' }).lean();
        if (imported.length < 20) {
          return next(
            badRequest(
              `At least 20 imported historical records are required to train (found ${imported.length})`,
              'INSUFFICIENT_DATA'
            )
          );
        }
        records = imported;
        datasetHash = crypto
          .createHash('sha256')
          .update(JSON.stringify(imported.map((r) => ({ f: r.features, o: r.outcome }))))
          .digest('hex')
          .slice(0, 16);
      }

      const trained = trainLogisticModel(records, {
        seed,
        lambda,
        dataSource: source,
      });

      const versionName =
        name || `logreg-${source}-seed${seed}-${new Date().toISOString().slice(0, 10)}`;

      const model = await ModelVersion.create({
        name: versionName,
        trainedAt: new Date(),
        seed,
        datasetHash,
        dataSource: source,
        featureSpec: trained.featureSpec,
        weights: trained.weights,
        intercept: trained.intercept,
        scaler: trained.scaler,
        metrics: trained.metrics,
        calibrationBins: trained.calibrationBins,
        importances: trained.importances,
        hyperparameters: trained.hyperparameters,
        convergence: trained.convergence,
        disclaimer: trained.disclaimer,
        isActive: false,
      });

      return res.status(201).json({ model });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/models/:id/activate',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: activateSchema }),
  async (req, res, next) => {
    try {
      const target = await ModelVersion.findById(req.params.id);
      if (!target) {
        return next(notFound('Model version not found'));
      }

      const prevActive = await ModelVersion.findOne({ isActive: true }).select('_id name').lean();
      await ModelVersion.updateMany({ isActive: true }, { $set: { isActive: false } });

      target.isActive = true;
      await target.save();

      await AuditLog.create({
        actorId: req.user.id,
        role: req.user.role,
        action: 'model.activate',
        targetType: 'ModelVersion',
        targetId: String(target._id),
        summary: `Activated model "${target.name}" (${target.dataSource})`,
        reason: req.body.reason,
        before: prevActive ? { activeModelId: String(prevActive._id), name: prevActive.name } : null,
        after: { activeModelId: String(target._id), name: target.name },
      });

      return res.json({ model: target });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/models/:id/calibration',
  requireAuth,
  requireRole('admin'),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const model = await ModelVersion.findById(req.params.id)
        .select('name dataSource metrics calibrationBins disclaimer')
        .lean();
      if (!model) {
        return next(notFound('Model version not found'));
      }
      return res.json({
        modelId: String(model._id),
        name: model.name,
        dataSource: model.dataSource,
        brierScore: model.metrics.brierScore,
        logLoss: model.metrics.logLoss,
        calibrationBins: model.calibrationBins,
        disclaimer: model.disclaimer,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups/:id/prediction',
  requireAuth,
  requireRole('admin', 'mentor'),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup) {
        return next(notFound('Startup not found'));
      }
      if (req.user.role === 'mentor') {
        const isAssigned = (startup.reviewerIds || []).some((rid) => String(rid) === req.user.id);
        if (!isAssigned) {
          return next(notFound('Startup not found'));
        }
      }

      const model = await ModelVersion.findOne({ isActive: true }).lean();
      if (!model) {
        return next(notFound('No active model version found', 'NO_ACTIVE_MODEL'));
      }

      const evals = await Evaluation.find({ startupId: startup._id }).lean();
      let evaluationAverage = null;
      if (evals.length > 0) {
        const criteria = ['team', 'product', 'market', 'traction', 'financial', 'impact'];
        const total = evals.reduce((sum, e) => {
          const avg = criteria.reduce((s, c) => s + e.scores[c], 0) / criteria.length;
          return sum + avg;
        }, 0);
        evaluationAverage = total / evals.length;
      }

      const explained = explain(model, { ...startup, evaluationAverage });

      return res.json({
        startupId: String(startup._id),
        modelId: String(model._id),
        modelName: model.name,
        dataSource: model.dataSource,
        disclaimer: model.disclaimer,
        probability: explained.probability,
        logit: explained.logit,
        topHelpful: explained.topHelpful,
        topHarmful: explained.topHarmful,
        contributions: explained.contributions,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
