const express = require('express');
const { KpiReport } = require('../models/KpiReport');
const { Startup } = require('../models/Startup');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { canViewStartup } = require('./startups');
const {
  createKpiSchema,
  updateKpiSchema,
  kpiParamsSchema,
  startupIdParamSchema,
} = require('../schemas/kpi');
const { badRequest, conflict, notFound } = require('../utils/errors');

const router = express.Router();

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

router.post(
  '/startups/:id/kpis',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: startupIdParamSchema, body: createKpiSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }

      const limit = req.app.locals.config.limits.kpis;
      const count = await KpiReport.countDocuments();
      if (count >= limit) {
        return next(badRequest(`KPI report limit of ${limit} reached`, 'LIMIT_EXCEEDED'));
      }

      const exists = await KpiReport.exists({ startupId: startup._id, month: req.body.month });
      if (exists) {
        return next(conflict(`KPI report for ${req.body.month} already exists`, 'KPI_EXISTS'));
      }

      const report = await KpiReport.create({
        ...req.body,
        startupId: startup._id,
      });

      return res.status(201).json({ kpi: report });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups/:id/kpis',
  requireAuth,
  validate({ params: startupIdParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Startup not found'));
      }

      const kpis = await KpiReport.find({ startupId: startup._id })
        .sort({ month: 1 })
        .lean();

      return res.json({ kpis });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/startups/:id/kpis/:kpiId',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: kpiParamsSchema, body: updateKpiSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }

      const kpi = await KpiReport.findOne({ _id: req.params.kpiId, startupId: startup._id });
      if (!kpi) {
        return next(notFound('KPI report not found'));
      }

      if (Date.now() - new Date(kpi.createdAt).getTime() > SEVEN_DAYS_MS) {
        return next(badRequest('KPI reports can only be edited within 7 days of creation', 'EDIT_WINDOW_EXPIRED'));
      }

      Object.assign(kpi, req.body);
      await kpi.save();
      return res.json({ kpi });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
