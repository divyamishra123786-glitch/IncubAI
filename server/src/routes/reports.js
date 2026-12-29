const express = require('express');
const { Cohort } = require('../models/Cohort');
const { Startup } = require('../models/Startup');
const { KpiReport } = require('../models/KpiReport');
const { AllocationPlan } = require('../models/AllocationPlan');
const { ModelVersion } = require('../models/ModelVersion');
const { Evaluation } = require('../models/Evaluation');
const { predict } = require('../engines/logistic');
const { forecastRunway } = require('../engines/forecast');
const { computeHealthScore } = require('../engines/health');
const { generateNarrative } = require('../engines/narrative');
const { toSafeCsv } = require('../utils/csv');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { narrativeRateLimiter } = require('../middleware/rateLimit');
const { canViewStartup } = require('./startups');
const { objectIdSchema } = require('../schemas/common');
const { z } = require('zod');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();
const idParamSchema = z.object({ id: objectIdSchema });

router.get(
  '/startups/:id/forecast',
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Startup not found'));
      }

      const kpis = await KpiReport.find({ startupId: startup._id }).sort({ month: 1 }).lean();
      if (kpis.length < 3) {
        return next(
          badRequest(
            'At least 3 months of KPI history are required for Monte Carlo forecasting',
            'INSUFFICIENT_HISTORY'
          )
        );
      }

      const forecast = forecastRunway(kpis, { seed: 42, simulations: 5000 });
      return res.json({
        startupId: String(startup._id),
        forecast,
        disclaimer: 'Stochastic simulation based on historical KPI drift; not a guarantee.',
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups/:id/health',
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Startup not found'));
      }

      const [kpis, activeModel, evals] = await Promise.all([
        KpiReport.find({ startupId: startup._id }).sort({ month: 1 }).lean(),
        ModelVersion.findOne({ isActive: true }).lean(),
        Evaluation.find({ startupId: startup._id }).lean(),
      ]);

      // Founders must NEVER see internal model probabilities
      let modelProbability = null;
      if (req.user.role !== 'founder' && activeModel) {
        let evalAvg = null;
        if (evals.length > 0) {
          const criteria = ['team', 'product', 'market', 'traction', 'financial', 'impact'];
          evalAvg =
            evals.reduce(
              (sum, e) => sum + criteria.reduce((cSum, c) => cSum + e.scores[c], 0) / 6,
              0
            ) / evals.length;
        }
        modelProbability = predict(activeModel, { ...startup, evaluationAverage: evalAvg })
          .probability;
      }

      const health = computeHealthScore({
        modelProbability,
        kpis,
        now: new Date(),
      });

      return res.json({
        startupId: String(startup._id),
        health,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/startups/:id/narrative',
  requireAuth,
  requireRole('admin', 'mentor'),
  narrativeRateLimiter,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Startup not found'));
      }

      const [kpis, activeModel] = await Promise.all([
        KpiReport.find({ startupId: startup._id }).sort({ month: 1 }).lean(),
        ModelVersion.findOne({ isActive: true }).lean(),
      ]);

      const probability = activeModel ? predict(activeModel, startup).probability : null;
      const health = computeHealthScore({ modelProbability: probability, kpis, now: new Date() });
      const forecast = kpis.length >= 3 ? forecastRunway(kpis, { seed: 42, simulations: 1000 }) : null;

      const config = req.app.locals.config;
      const narrative = await generateNarrative({
        alias: 'Startup A',
        probability,
        health,
        forecast,
        provider: config.llmProvider,
        geminiApiKey: config.geminiApiKey,
        geminiModel: config.geminiModel,
      });

      return res.json({ narrative });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/cohorts/:id/report',
  requireAuth,
  requireRole('admin'),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const cohort = await Cohort.findById(req.params.id).lean();
      if (!cohort) return next(notFound('Cohort not found'));

      const [startups, activeModel, approvedPlan] = await Promise.all([
        Startup.find({ cohortId: cohort._id }).lean(),
        ModelVersion.findOne({ isActive: true }).lean(),
        AllocationPlan.findOne({ cohortId: cohort._id, status: 'approved' }).lean(),
      ]);

      const dataSource = activeModel ? activeModel.dataSource : 'synthetic';
      const funnel = {};
      const healthDist = { healthy: 0, watch: 0, 'at-risk': 0 };
      const portfolio = [];

      for (const s of startups) {
        funnel[s.status] = (funnel[s.status] || 0) + 1;
        const kpis = await KpiReport.find({ startupId: s._id }).sort({ month: 1 }).lean();
        const prob = activeModel ? predict(activeModel, s).probability : null;
        const health = computeHealthScore({ modelProbability: prob, kpis, now: new Date() });
        healthDist[health.category] += 1;

        let p50Runway = null;
        if (kpis.length >= 3) {
          p50Runway = forecastRunway(kpis, { seed: 42, simulations: 1000 }).runwayP50;
        }

        portfolio.push({
          startupId: String(s._id),
          name: s.name,
          sector: s.sector,
          stage: s.stage,
          status: s.status,
          healthScore: health.score,
          healthCategory: health.category,
          p50RunwayMonths: p50Runway,
        });
      }

      const format = String(req.query.format || 'json').toLowerCase();
      if (format === 'csv') {
        const headers = [
          'startupId',
          'name',
          'sector',
          'stage',
          'status',
          'healthScore',
          'healthCategory',
          'p50RunwayMonths',
        ];
        const csv = toSafeCsv(headers, portfolio);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="cohort-${cohort._id}-report.csv"`);
        return res.send(csv);
      }

      return res.json({
        cohort,
        dataSource,
        disclaimer: `Decision support, not a decision. Data source: ${dataSource}.`,
        funnel,
        healthDistribution: healthDist,
        allocationUtilization: approvedPlan ? approvedPlan.result.summary.used : null,
        portfolio,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
