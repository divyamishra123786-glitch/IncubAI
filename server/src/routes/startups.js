const express = require('express');
const mongoose = require('mongoose');
const { Startup } = require('../models/Startup');
const { Cohort } = require('../models/Cohort');
const { User } = require('../models/User');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { escapeRegex } = require('../schemas/common');
const {
  startupFieldsSchema,
  updateStartupDraftSchema,
  listStartupsQuerySchema,
  startupIdParamSchema,
  assignReviewersSchema,
  checkStartupCompleteness,
  hasProtectedAttribute,
} = require('../schemas/startup');
const { badRequest, notFound } = require('../utils/errors');

const router = express.Router();

function rejectProtectedAttributes(req, _res, next) {
  const found = hasProtectedAttribute(req.body);
  if (found) {
    return next(
      badRequest(
        `Protected attribute "${found}" is not permitted in startup applications`,
        'PROTECTED_ATTRIBUTE_REJECTED'
      )
    );
  }
  return next();
}

function canViewStartup(user, startup) {
  if (user.role === 'admin') return true;
  if (user.role === 'founder') {
    return String(startup.founderId) === user.id;
  }
  if (user.role === 'mentor') {
    return (startup.reviewerIds || []).some((rid) => String(rid) === user.id);
  }
  return false;
}

router.post(
  '/startups',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  rejectProtectedAttributes,
  validate({ body: startupFieldsSchema }),
  async (req, res, next) => {
    try {
      const limit = req.app.locals.config.limits.startups;
      const count = await Startup.countDocuments();
      if (count >= limit) {
        return next(badRequest(`Startup limit of ${limit} reached`, 'LIMIT_EXCEEDED'));
      }

      const cohort = await Cohort.findById(req.body.cohortId);
      if (!cohort || cohort.status === 'closed') {
        return next(badRequest('Cohort is not open for applications', 'COHORT_CLOSED'));
      }

      const startup = await Startup.create({
        ...req.body,
        founderId: req.user.id,
        status: 'draft',
      });

      return res.status(201).json({ startup });
    } catch (err) {
      return next(err);
    }
  }
);

router.patch(
  '/startups/:id',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  rejectProtectedAttributes,
  validate({ params: startupIdParamSchema, body: updateStartupDraftSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }
      if (startup.status !== 'draft') {
        return next(badRequest('Only draft applications can be edited', 'NOT_A_DRAFT'));
      }

      Object.assign(startup, req.body);
      await startup.save();
      return res.json({ startup });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/startups/:id/submit',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: startupIdParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }
      if (startup.status !== 'draft') {
        return next(badRequest('Application has already been submitted', 'ALREADY_SUBMITTED'));
      }

      const missing = checkStartupCompleteness(startup);
      if (missing.length > 0) {
        return next(
          badRequest(
            `Application incomplete. Required: ${missing.join(', ')}`,
            'INCOMPLETE_APPLICATION'
          )
        );
      }

      startup.status = 'submitted';
      await startup.save();
      return res.json({ startup });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups',
  requireAuth,
  validate({ query: listStartupsQuerySchema }),
  async (req, res, next) => {
    try {
      const { cohortId, sector, stage, status, search, sort, page, limit } = req.query;
      const filter = {};

      if (req.user.role === 'founder') {
        filter.founderId = req.user.id;
      } else if (req.user.role === 'mentor') {
        filter.reviewerIds = req.user.id;
      }

      if (cohortId) filter.cohortId = cohortId;
      if (sector) filter.sector = sector;
      if (stage) filter.stage = stage;
      if (status) filter.status = status;
      if (search) {
        const safe = escapeRegex(search);
        filter.$or = [
          { name: { $regex: safe, $options: 'i' } },
          { tagline: { $regex: safe, $options: 'i' } },
        ];
      }

      const sortMap = {
        newest: { createdAt: -1 },
        oldest: { createdAt: 1 },
        name: { name: 1 },
        revenue: { monthlyRevenueINR: -1 },
      };

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        Startup.find(filter)
          .sort(sortMap[sort] || { createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        Startup.countDocuments(filter),
      ]);

      return res.json({
        items,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit) || 1,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups/:id',
  requireAuth,
  validate({ params: startupIdParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Startup not found'));
      }

      // Founders see their startup status and admin decision feedback only — never model scores or mentor evaluations
      if (req.user.role === 'founder') {
        return res.json({ startup });
      }

      let evaluationsSummary = null;
      if (mongoose.models.Evaluation) {
        const evals = await mongoose.models.Evaluation.find({ startupId: startup._id }).lean();
        if (evals.length > 0) {
          const criteria = ['team', 'product', 'market', 'traction', 'financial', 'impact'];
          const averages = {};
          let overallSum = 0;
          for (const c of criteria) {
            const sum = evals.reduce((acc, e) => acc + e.scores[c], 0);
            averages[c] = Number((sum / evals.length).toFixed(2));
            overallSum += averages[c];
          }
          evaluationsSummary = {
            count: evals.length,
            overallAverage: Number((overallSum / criteria.length).toFixed(2)),
            criteriaAverages: averages,
          };
        }
      }

      return res.json({
        startup,
        evaluationsSummary,
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/startups/:id/reviewers',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: startupIdParamSchema, body: assignReviewersSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup) {
        return next(notFound('Startup not found'));
      }

      const uniqueIds = [...new Set(req.body.reviewerIds)];
      const mentors = await User.find({
        _id: { $in: uniqueIds },
        role: 'mentor',
      }).select('_id');

      if (mentors.length !== uniqueIds.length) {
        return next(badRequest('All assigned reviewers must be valid mentor accounts', 'INVALID_MENTOR'));
      }

      startup.reviewerIds = uniqueIds;
      if (startup.status === 'submitted') {
        startup.status = 'in-review';
      }
      await startup.save();

      return res.json({ startup });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = { router, canViewStartup };
