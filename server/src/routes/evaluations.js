const express = require('express');
const { z } = require('zod');
const { Evaluation } = require('../models/Evaluation');
const { EvaluationComment } = require('../models/EvaluationComment');
const { Startup } = require('../models/Startup');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { upsertEvaluationSchema, startupIdParamSchema } = require('../schemas/evaluation');
const { objectIdSchema, safeString } = require('../schemas/common');
const { notFound } = require('../utils/errors');

const router = express.Router();
const commentBodySchema = z.object({ body: safeString({ min: 1, max: 2000, allowNewlines: true }) }).strict();
const evalIdParamSchema = z.object({ id: objectIdSchema });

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

async function canAccessEvaluationComments(user, evaluation) {
  if (!evaluation) return false;
  if (user.role === 'admin') return true;
  if (user.role === 'mentor') return String(evaluation.mentorId) === user.id;
  if (user.role === 'founder') {
    const startup = await Startup.findById(evaluation.startupId).select('founderId status').lean();
    return Boolean(
      startup &&
        String(startup.founderId) === user.id &&
        ['accepted', 'waitlisted', 'rejected', 'graduated', 'exited'].includes(startup.status)
    );
  }
  return false;
}

router.post(
  '/evaluations/:id/comments',
  requireAuth,
  writeRateLimiter,
  validate({ params: evalIdParamSchema, body: commentBodySchema }),
  async (req, res, next) => {
    try {
      const evaluation = await Evaluation.findById(req.params.id).lean();
      if (!(await canAccessEvaluationComments(req.user, evaluation))) {
        return next(notFound('Evaluation not found'));
      }

      const comment = await EvaluationComment.create({
        evaluationId: evaluation._id,
        authorId: req.user.id,
        authorRole: req.user.role,
        body: req.body.body,
      });

      return res.status(201).json({ comment });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/evaluations/:id/comments',
  requireAuth,
  validate({ params: evalIdParamSchema }),
  async (req, res, next) => {
    try {
      const evaluation = await Evaluation.findById(req.params.id).lean();
      if (!(await canAccessEvaluationComments(req.user, evaluation))) {
        return next(notFound('Evaluation not found'));
      }

      const comments = await EvaluationComment.find({ evaluationId: evaluation._id })
        .populate('authorId', 'name role')
        .sort({ createdAt: 1 })
        .lean();

      const sanitized = comments.map((c) => ({
        id: String(c._id),
        body: c.body,
        authorRole: c.authorRole,
        // Hide mentor identity from founders
        authorName:
          req.user.role === 'founder' && c.authorRole === 'mentor'
            ? 'Reviewer'
            : c.authorId?.name || c.authorRole,
        createdAt: c.createdAt,
      }));

      return res.json({ comments: sanitized });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
