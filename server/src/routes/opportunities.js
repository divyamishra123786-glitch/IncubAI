const express = require('express');
const { z } = require('zod');
const {
  FundingOpportunity,
  OPPORTUNITY_STATUSES,
  STAGE_RANKS,
} = require('../models/FundingOpportunity');
const { FundingApplication } = require('../models/FundingApplication');
const { Startup, SECTORS } = require('../models/Startup');
const { KpiReport } = require('../models/KpiReport');
const { computeHealthScore } = require('../engines/health');
const { recommendOpportunities } = require('../engines/recommendations');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { objectIdSchema, safeString, paginationQuerySchema } = require('../schemas/common');
const { AppError, badRequest, conflict, notFound } = require('../utils/errors');

const router = express.Router();

const ELIGIBILITY_FIELDS = [
  'sector',
  'minStageRank',
  'maxStageRank',
  'minAmountINR',
  'maxAmountINR',
  'minScore',
  'opensAt',
  'deadline',
];

const createOpportunitySchema = z
  .object({
    title: safeString({ min: 3, max: 140 }),
    description: safeString({ min: 10, max: 2000, allowNewlines: true }),
    sector: z.enum(SECTORS).nullable().optional().default(null),
    minStageRank: z.number().int().min(1).max(4),
    maxStageRank: z.number().int().min(1).max(4),
    minAmountINR: z.number().min(0).max(1e10),
    maxAmountINR: z.number().min(0).max(1e10),
    minScore: z.number().min(0).max(100).optional().default(0),
    opensAt: z.coerce.date(),
    deadline: z.coerce.date(),
    status: z.enum(OPPORTUNITY_STATUSES).optional().default('draft'),
  })
  .strict()
  .refine((d) => d.minStageRank <= d.maxStageRank, { message: 'minStageRank <= maxStageRank required' })
  .refine((d) => d.minAmountINR <= d.maxAmountINR, { message: 'minAmountINR <= maxAmountINR required' })
  .refine((d) => d.deadline > d.opensAt, { message: 'deadline must be after opensAt' });

const updateOpportunitySchema = z
  .object({
    title: safeString({ min: 3, max: 140 }).optional(),
    description: safeString({ min: 10, max: 2000, allowNewlines: true }).optional(),
    sector: z.enum(SECTORS).nullable().optional(),
    minStageRank: z.number().int().min(1).max(4).optional(),
    maxStageRank: z.number().int().min(1).max(4).optional(),
    minAmountINR: z.number().min(0).max(1e10).optional(),
    maxAmountINR: z.number().min(0).max(1e10).optional(),
    minScore: z.number().min(0).max(100).optional(),
    opensAt: z.coerce.date().optional(),
    deadline: z.coerce.date().optional(),
    status: z.enum(OPPORTUNITY_STATUSES).optional(),
  })
  .strict();

const applySchema = z
  .object({
    startupId: objectIdSchema,
    amountRequestedINR: z.number().min(0).max(1e10),
    coverNote: safeString({ min: 0, max: 1000, allowNewlines: true }).optional().default(''),
  })
  .strict();

const appStatusSchema = z
  .object({
    status: z.enum(['under-review', 'accepted', 'declined']),
  })
  .strict();

const idParamSchema = z.object({ id: objectIdSchema });

const ALLOWED_APP_TRANSITIONS = {
  submitted: new Set(['under-review']),
  'under-review': new Set(['accepted', 'declined']),
};

async function getStartupScore(startupId) {
  const kpis = await KpiReport.find({ startupId }).sort({ month: 1 }).lean();
  return computeHealthScore({ kpis, now: new Date() }).score;
}

router.post(
  '/opportunities',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ body: createOpportunitySchema }),
  async (req, res, next) => {
    try {
      const opp = await FundingOpportunity.create({
        ...req.body,
        createdById: req.user.id,
      });
      return res.status(201).json({ opportunity: opp });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/opportunities',
  requireAuth,
  validate({
    query: paginationQuerySchema.extend({
      sector: z.enum(SECTORS).optional(),
      status: z.enum(OPPORTUNITY_STATUSES).optional(),
    }),
  }),
  async (req, res, next) => {
    try {
      const { page, limit, sector, status } = req.query;
      const filter = {};
      if (req.user.role !== 'admin') {
        filter.status = status && status !== 'draft' ? status : 'open';
      } else if (status) {
        filter.status = status;
      }
      if (sector) filter.sector = sector;

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        FundingOpportunity.find(filter).sort({ deadline: 1 }).skip(skip).limit(limit).lean(),
        FundingOpportunity.countDocuments(filter),
      ]);

      return res.json({
        items,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/opportunities/:id',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: updateOpportunitySchema }),
  async (req, res, next) => {
    try {
      const opp = await FundingOpportunity.findById(req.params.id);
      if (!opp) return next(notFound('Funding opportunity not found'));

      const hasApplications = await FundingApplication.exists({ opportunityId: opp._id });
      if (hasApplications) {
        const mutatesEligibility = ELIGIBILITY_FIELDS.some((f) => req.body[f] !== undefined);
        if (mutatesEligibility) {
          return next(
            conflict(
              'Eligibility fields cannot be modified after applications have been submitted',
              'ELIGIBILITY_LOCKED'
            )
          );
        }
      }

      Object.assign(opp, req.body);
      if (opp.minStageRank > opp.maxStageRank || opp.minAmountINR > opp.maxAmountINR || opp.deadline <= opp.opensAt) {
        return next(badRequest('Invalid opportunity ranges or dates', 'VALIDATION_ERROR'));
      }
      await opp.save();
      return res.json({ opportunity: opp });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups/:id/recommendations',
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup) return next(notFound('Startup not found'));
      if (req.user.role !== 'admin' && String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }
      if (!['accepted', 'graduated'].includes(startup.status)) {
        return next(
          new AppError(
            422,
            'STARTUP_NOT_APPROVED',
            'Only accepted or graduated startups can receive funding recommendations'
          )
        );
      }

      const [opportunities, existingApps, score] = await Promise.all([
        FundingOpportunity.find({ status: 'open' }).lean(),
        FundingApplication.find({ startupId: startup._id }).select('opportunityId').lean(),
        getStartupScore(startup._id),
      ]);

      const appliedIds = new Set(existingApps.map((a) => String(a.opportunityId)));
      const recommendations = recommendOpportunities({
        startup: { ...startup, score },
        opportunities,
        appliedIds,
        now: new Date(),
      });

      return res.json({
        recommendations,
        disclaimer: 'Rule-based eligibility and ranking only, not a guarantee of funding.',
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/opportunities/:id/applications',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: applySchema }),
  async (req, res, next) => {
    try {
      const [opp, startup] = await Promise.all([
        FundingOpportunity.findById(req.params.id).lean(),
        Startup.findById(req.body.startupId).lean(),
      ]);

      if (!opp || opp.status === 'draft') return next(notFound('Funding opportunity not found'));
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }

      const now = new Date();
      if (opp.status !== 'open' || now < new Date(opp.opensAt) || now >= new Date(opp.deadline)) {
        return next(new AppError(422, 'DEADLINE_PASSED', 'This opportunity is closed'));
      }
      if (!['accepted', 'graduated'].includes(startup.status)) {
        return next(new AppError(422, 'STARTUP_NOT_APPROVED', 'Startup must be accepted before applying'));
      }
      if (opp.sector && opp.sector !== startup.sector) {
        return next(new AppError(422, 'INELIGIBLE_SECTOR', 'Startup sector does not match opportunity'));
      }

      const stageRank = STAGE_RANKS[startup.stage] || 1;
      if (stageRank < opp.minStageRank || stageRank > opp.maxStageRank) {
        return next(new AppError(422, 'INELIGIBLE_STAGE', 'Startup stage is outside opportunity range'));
      }
      if (
        req.body.amountRequestedINR < opp.minAmountINR ||
        req.body.amountRequestedINR > opp.maxAmountINR
      ) {
        return next(new AppError(422, 'INELIGIBLE_AMOUNT', 'Requested amount is outside opportunity range'));
      }

      const score = await getStartupScore(startup._id);
      if (score < (opp.minScore || 0)) {
        return next(new AppError(422, 'INELIGIBLE_SCORE', 'Startup score is below opportunity minimum'));
      }

      const duplicate = await FundingApplication.exists({
        opportunityId: opp._id,
        startupId: startup._id,
      });
      if (duplicate) {
        return next(conflict('Startup has already applied to this opportunity', 'DUPLICATE_APPLICATION'));
      }

      const application = await FundingApplication.create({
        opportunityId: opp._id,
        startupId: startup._id,
        amountRequestedINR: req.body.amountRequestedINR,
        coverNote: req.body.coverNote,
        status: 'submitted',
      });

      return res.status(201).json({ application });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/applications',
  requireAuth,
  requireRole('founder', 'admin'),
  validate({ query: paginationQuerySchema }),
  async (req, res, next) => {
    try {
      const { page, limit } = req.query;
      const filter = {};
      if (req.user.role === 'founder') {
        const myStartups = await Startup.find({ founderId: req.user.id }).select('_id').lean();
        filter.startupId = { $in: myStartups.map((s) => s._id) };
      }

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        FundingApplication.find(filter)
          .populate('opportunityId', 'title status deadline')
          .populate('startupId', 'name sector stage')
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        FundingApplication.countDocuments(filter),
      ]);

      return res.json({
        items,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/applications/:id/status',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: appStatusSchema }),
  async (req, res, next) => {
    try {
      const current = await FundingApplication.findById(req.params.id).lean();
      if (!current) return next(notFound('Application not found'));

      const allowed = ALLOWED_APP_TRANSITIONS[current.status];
      if (!allowed || !allowed.has(req.body.status)) {
        return next(
          conflict(
            `Cannot transition application from ${current.status} to ${req.body.status}`,
            'INVALID_TRANSITION'
          )
        );
      }

      const updated = await FundingApplication.findOneAndUpdate(
        { _id: current._id, status: current.status },
        { $set: { status: req.body.status } },
        { new: true }
      );
      if (!updated) {
        return next(conflict('Application status changed concurrently', 'CONCURRENT_UPDATE'));
      }

      return res.json({ application: updated });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/applications/:id/withdraw',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const appDoc = await FundingApplication.findById(req.params.id);
      if (!appDoc) return next(notFound('Application not found'));

      const startup = await Startup.findById(appDoc.startupId).lean();
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Application not found'));
      }
      if (!['submitted', 'under-review'].includes(appDoc.status)) {
        return next(conflict('Only undecided applications can be withdrawn', 'INVALID_TRANSITION'));
      }

      appDoc.status = 'withdrawn';
      await appDoc.save();
      return res.json({ application: appDoc });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
