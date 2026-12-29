const express = require('express');
const { z } = require('zod');
const { AllocationPlan } = require('../models/AllocationPlan');
const { Cohort } = require('../models/Cohort');
const { Startup } = require('../models/Startup');
const { User } = require('../models/User');
const { ModelVersion } = require('../models/ModelVersion');
const { KpiReport } = require('../models/KpiReport');
const { Evaluation } = require('../models/Evaluation');
const { AuditLog } = require('../models/AuditLog');
const { predict } = require('../engines/logistic');
const { computeHealthScore } = require('../engines/health');
const { runAllocationScenario, comparePlans } = require('../engines/allocation/planner');
const { toSafeCsv } = require('../utils/csv');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { objectIdSchema, reasonSchema, safeString } = require('../schemas/common');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();

const runScenarioSchema = z
  .object({
    name: safeString({ min: 2, max: 120 }).optional(),
    fundingINR: z.number().min(0).max(1e11).optional(),
    mentorSlots: z.number().int().min(0).max(500).optional(),
    seats: z.number().int().min(0).max(1000).optional(),
    labHours: z.number().int().min(0).max(100000).optional(),
    cloudCreditsINR: z.number().min(0).max(1e10).optional(),
    reservePct: z.number().min(0).max(90).default(10),
    minTrancheINR: z.number().min(0).max(1e9).default(100000),
    perStartupCapINR: z.number().min(0).max(1e10).optional(),
  })
  .strict();

const approveSchema = z.object({ reason: reasonSchema }).strict();
const idParamSchema = z.object({ id: objectIdSchema });
const compareQuerySchema = z.object({ a: objectIdSchema, b: objectIdSchema });

router.post(
  '/cohorts/:id/plans',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: runScenarioSchema }),
  async (req, res, next) => {
    try {
      const cohort = await Cohort.findById(req.params.id).lean();
      if (!cohort) return next(notFound('Cohort not found'));

      const startups = await Startup.find({
        cohortId: cohort._id,
        status: { $in: ['accepted', 'in-review', 'submitted'] },
      }).lean();

      const mentors = await User.find({ role: 'mentor' }).lean();
      const activeModel = await ModelVersion.findOne({ isActive: true }).lean();
      const dataSource = activeModel ? activeModel.dataSource : 'synthetic';

      const enrichedStartups = [];
      for (const s of startups) {
        const [kpis, evals] = await Promise.all([
          KpiReport.find({ startupId: s._id }).sort({ month: 1 }).lean(),
          Evaluation.find({ startupId: s._id }).lean(),
        ]);

        let evalAvg = null;
        if (evals.length > 0) {
          const criteria = ['team', 'product', 'market', 'traction', 'financial', 'impact'];
          evalAvg =
            evals.reduce(
              (sum, e) => sum + criteria.reduce((cSum, c) => cSum + e.scores[c], 0) / 6,
              0
            ) / evals.length;
        }

        const modelProb = activeModel
          ? predict(activeModel, { ...s, evaluationAverage: evalAvg }).probability
          : 0.5;
        const health = computeHealthScore({ modelProbability: modelProb, kpis, now: new Date() });

        enrichedStartups.push({
          id: String(s._id),
          name: s.name,
          fundingRequestedINR: s.fundingRequestedINR || 0,
          expectedValue: modelProb,
          needs: s.needs || [],
          healthScore: health.score,
        });
      }

      const budget = {
        fundingINR: req.body.fundingINR ?? cohort.budget.fundingINR,
        mentorSlots: req.body.mentorSlots ?? cohort.budget.mentorSlots,
        seats: req.body.seats ?? cohort.budget.seats,
        labHours: req.body.labHours ?? cohort.budget.labHours,
        cloudCreditsINR: req.body.cloudCreditsINR ?? cohort.budget.cloudCreditsINR,
      };

      const scenario = runAllocationScenario({
        startups: enrichedStartups,
        mentors: mentors.map((m) => ({
          id: String(m._id),
          skills: m.skills || [],
          capacityStartups: m.capacityStartups ?? 3,
          currentLoad: 0,
        })),
        budget,
        constraints: {
          reservePct: req.body.reservePct,
          minTrancheINR: req.body.minTrancheINR,
          perStartupCapINR: req.body.perStartupCapINR,
        },
        dataSource,
      });

      const plan = await AllocationPlan.create({
        cohortId: cohort._id,
        name: req.body.name || `Plan ${new Date().toISOString().slice(0, 16)}`,
        status: 'draft',
        inputs: { budget, constraints: req.body },
        result: scenario.result,
        baselines: scenario.baselines,
        dataSource: scenario.dataSource,
        disclaimer: scenario.disclaimer,
        createdBy: req.user.id,
      });

      return res.status(201).json({ plan });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/cohorts/:id/plans',
  requireAuth,
  requireRole('admin'),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const plans = await AllocationPlan.find({ cohortId: req.params.id })
        .sort({ createdAt: -1 })
        .lean();
      return res.json({ plans });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/plans/:id',
  requireAuth,
  requireRole('admin'),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const plan = await AllocationPlan.findById(req.params.id).lean();
      if (!plan) return next(notFound('Allocation plan not found'));
      return res.json({ plan });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/plans/compare',
  requireAuth,
  requireRole('admin'),
  validate({ query: compareQuerySchema }),
  async (req, res, next) => {
    try {
      const [planA, planB] = await Promise.all([
        AllocationPlan.findById(req.query.a).lean(),
        AllocationPlan.findById(req.query.b).lean(),
      ]);
      if (!planA || !planB) {
        return next(notFound('One or both allocation plans not found'));
      }
      return res.json({ comparison: comparePlans(planA, planB) });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/plans/:id/approve',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: approveSchema }),
  async (req, res, next) => {
    try {
      const plan = await AllocationPlan.findById(req.params.id);
      if (!plan) return next(notFound('Allocation plan not found'));
      if (plan.status === 'approved') {
        return next(badRequest('Allocation plan is already approved and immutable', 'ALREADY_APPROVED'));
      }

      await AllocationPlan.updateMany(
        { cohortId: plan.cohortId, status: 'approved' },
        { $set: { status: 'superseded' } }
      );

      plan.status = 'approved';
      plan.approvedBy = req.user.id;
      plan.approvedAt = new Date();
      plan.approvalReason = req.body.reason;
      await plan.save();

      await AuditLog.create({
        actorId: req.user.id,
        role: req.user.role,
        action: 'plan.approve',
        targetType: 'AllocationPlan',
        targetId: String(plan._id),
        summary: `Approved allocation plan "${plan.name}"`,
        reason: req.body.reason,
        after: { status: 'approved', used: plan.result.summary.used },
      });

      return res.json({ plan });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/plans/:id/export',
  requireAuth,
  requireRole('admin'),
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const plan = await AllocationPlan.findById(req.params.id).lean();
      if (!plan) return next(notFound('Allocation plan not found'));

      const format = String(req.query.format || 'json').toLowerCase();
      if (format === 'csv') {
        const headers = [
          'startupId',
          'name',
          'fundingTier',
          'fundingINR',
          'seats',
          'labHours',
          'cloudCreditsINR',
          'mentorId',
          'bindingConstraint',
        ];
        const csv = toSafeCsv(headers, plan.result.perStartup || []);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="plan-${plan._id}.csv"`);
        return res.send(csv);
      }

      return res.json({ plan });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
