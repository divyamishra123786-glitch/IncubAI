const express = require('express');
const { Evaluation } = require('../models/Evaluation');
const { Startup } = require('../models/Startup');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { upsertEvaluationSchema, startupIdParamSchema } = require('../schemas/evaluation');
const { notFound } = require('../utils/errors');

const router = express.Router();

const CRITERIA = ['team', 'product', 'market', 'traction', 'financial', 'impact'];

router.put(
  '/startups/:id/evaluations',
  requireAuth,
  requireRole('mentor'),
  writeRateLimiter,
  validate({ params: startupIdParamSchema, body: upsertEvaluationSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup) {
        return next(notFound('Startup not found'));
      }

      const isAssigned = (startup.reviewerIds || []).some((rid) => String(rid) === req.user.id);
      if (!isAssigned) {
        return next(notFound('Startup not found'));
      }

      const evaluation = await Evaluation.findOneAndUpdate(
        { startupId: startup._id, mentorId: req.user.id },
        {
          $set: {
            scores: req.body.scores,
            comment: req.body.comment,
            at: new Date(),
          },
        },
        { upsert: true, new: true, runValidators: true }
      );

      return res.json({ evaluation });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/startups/:id/evaluations',
  requireAuth,
  requireRole('admin', 'mentor'),
  validate({ params: startupIdParamSchema }),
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

      const evaluations = await Evaluation.find({ startupId: startup._id })
        .populate('mentorId', 'name email skills')
        .sort({ at: -1 })
        .lean();

      const criteriaAverages = {};
      const disagreedCriteria = [];
      let overallSum = 0;

      if (evaluations.length > 0) {
        for (const c of CRITERIA) {
          const vals = evaluations.map((e) => e.scores[c]);
          const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
          criteriaAverages[c] = Number(avg.toFixed(2));
          overallSum += avg;
          if (Math.max(...vals) - Math.min(...vals) >= 2) {
            disagreedCriteria.push(c);
          }
        }
      }

      return res.json({
        evaluations,
        aggregate: {
          count: evaluations.length,
          overallAverage:
            evaluations.length > 0 ? Number((overallSum / CRITERIA.length).toFixed(2)) : null,
          criteriaAverages,
          disagreement: disagreedCriteria.length > 0,
          disagreedCriteria,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
