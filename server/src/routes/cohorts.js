const express = require('express');
const mongoose = require('mongoose');
const { Cohort } = require('../models/Cohort');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const {
  createCohortSchema,
  updateCohortSchema,
  budgetSchema,
  cohortIdParamSchema,
} = require('../schemas/cohort');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();

router.get('/cohorts', requireAuth, async (req, res, next) => {
  try {
    const filter = req.user.role === 'founder' ? { status: { $in: ['open', 'running'] } } : {};
    const cohorts = await Cohort.find(filter).sort({ startsOn: -1 }).lean();
    return res.json({ cohorts });
  } catch (err) {
    return next(err);
  }
});

router.post(
  '/cohorts',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ body: createCohortSchema }),
  async (req, res, next) => {
    try {
      const limit = req.app.locals.config.limits.cohorts;
      const count = await Cohort.countDocuments();
      if (count >= limit) {
        return next(badRequest(`Cohort limit of ${limit} reached`, 'LIMIT_EXCEEDED'));
      }

      const cohort = await Cohort.create({
        ...req.body,
        createdBy: req.user.id,
      });
      return res.status(201).json({ cohort });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/cohorts/:id',
  requireAuth,
  validate({ params: cohortIdParamSchema }),
  async (req, res, next) => {
    try {
      const cohort = await Cohort.findById(req.params.id).lean();
      if (!cohort) {
        return next(notFound('Cohort not found'));
      }
      if (req.user.role === 'founder' && cohort.status === 'closed') {
        return next(notFound('Cohort not found'));
      }
      return res.json({ cohort });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/cohorts/:id',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: cohortIdParamSchema, body: updateCohortSchema }),
  async (req, res, next) => {
    try {
      const cohort = await Cohort.findById(req.params.id);
      if (!cohort) {
        return next(notFound('Cohort not found'));
      }

      Object.assign(cohort, req.body);
      if (cohort.endsOn <= cohort.startsOn) {
        return next(badRequest('endsOn must be after startsOn', 'VALIDATION_ERROR'));
      }
      await cohort.save();
      return res.json({ cohort });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/cohorts/:id/budget',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: cohortIdParamSchema, body: budgetSchema }),
  async (req, res, next) => {
    try {
      const cohort = await Cohort.findByIdAndUpdate(
        req.params.id,
        { $set: { budget: req.body } },
        { new: true, runValidators: true }
      );
      if (!cohort) {
        return next(notFound('Cohort not found'));
      }
      return res.json({ cohort });
    } catch (err) {
      return next(err);
    }
  }
);

router.delete(
  '/cohorts/:id',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: cohortIdParamSchema }),
  async (req, res, next) => {
    try {
      if (mongoose.models.Startup) {
        const hasStartups = await mongoose.models.Startup.exists({ cohortId: req.params.id });
        if (hasStartups) {
          return next(badRequest('Cannot delete a cohort with existing startups', 'COHORT_IN_USE'));
        }
      }
      const deleted = await Cohort.findByIdAndDelete(req.params.id);
      if (!deleted) {
        return next(notFound('Cohort not found'));
      }
      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/cohorts/:id/overview',
  requireAuth,
  requireRole('admin'),
  validate({ params: cohortIdParamSchema }),
  async (req, res, next) => {
    try {
      const cohort = await Cohort.findById(req.params.id).lean();
      if (!cohort) {
        return next(notFound('Cohort not found'));
      }

      const Startup = mongoose.models.Startup;
      const AllocationPlan = mongoose.models.AllocationPlan;

      const startups = Startup ? await Startup.find({ cohortId: cohort._id }).lean() : [];

      const statusCounts = {};
      const stageMix = {};
      const sectorMix = {};
      for (const s of startups) {
        statusCounts[s.status] = (statusCounts[s.status] || 0) + 1;
        stageMix[s.stage] = (stageMix[s.stage] || 0) + 1;
        sectorMix[s.sector] = (sectorMix[s.sector] || 0) + 1;
      }

      let resourceUsage = {
        fundingINR: 0,
        mentorSlots: 0,
        seats: 0,
        labHours: 0,
        cloudCreditsINR: 0,
      };
      if (AllocationPlan) {
        const approvedPlan = await AllocationPlan.findOne({
          cohortId: cohort._id,
          status: 'approved',
        }).lean();
        if (approvedPlan && approvedPlan.result && approvedPlan.result.summary) {
          resourceUsage = approvedPlan.result.summary.used || resourceUsage;
        }
      }

      return res.json({
        cohort,
        totalStartups: startups.length,
        funnel: {
          draft: statusCounts.draft || 0,
          submitted: statusCounts.submitted || 0,
          inReview: statusCounts['in-review'] || 0,
          accepted: statusCounts.accepted || 0,
          waitlisted: statusCounts.waitlisted || 0,
          rejected: statusCounts.rejected || 0,
          graduated: statusCounts.graduated || 0,
          exited: statusCounts.exited || 0,
        },
        stageMix,
        sectorMix,
        resourceUsage,
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
