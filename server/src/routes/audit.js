const express = require('express');
const { z } = require('zod');
const { AuditLog } = require('../models/AuditLog');
const { Startup } = require('../models/Startup');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { decisionSchema, startupIdParamSchema } = require('../schemas/startup');
const { paginationQuerySchema, safeString, objectIdSchema } = require('../schemas/common');
const { notFound } = require('../utils/errors');

const router = express.Router();

const OUTCOME_TO_STATUS = {
  accept: 'accepted',
  waitlist: 'waitlisted',
  reject: 'rejected',
};

const listAuditQuerySchema = paginationQuerySchema.extend({
  action: safeString({ min: 1, max: 80 }).optional(),
  targetType: safeString({ min: 1, max: 60 }).optional(),
  actorId: objectIdSchema.optional(),
});

router.post(
  '/startups/:id/decision',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ params: startupIdParamSchema, body: decisionSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup) {
        return next(notFound('Startup not found'));
      }

      const nextStatus = OUTCOME_TO_STATUS[req.body.outcome];
      const before = { status: startup.status, decision: startup.decision };

      startup.status = nextStatus;
      startup.decision = {
        by: req.user.id,
        at: new Date(),
        outcome: nextStatus,
        reason: req.body.reason,
      };
      await startup.save();

      await AuditLog.create({
        actorId: req.user.id,
        role: req.user.role,
        action: `startup.decision.${req.body.outcome}`,
        targetType: 'Startup',
        targetId: String(startup._id),
        summary: `Startup "${startup.name}" marked ${nextStatus}`,
        reason: req.body.reason,
        before,
        after: { status: startup.status, decision: startup.decision },
      });

      return res.json({ startup });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/audit',
  requireAuth,
  requireRole('admin'),
  validate({ query: listAuditQuerySchema }),
  async (req, res, next) => {
    try {
      const { action, targetType, actorId, page, limit } = req.query;
      const filter = {};
      if (action) filter.action = action;
      if (targetType) filter.targetType = targetType;
      if (actorId) filter.actorId = actorId;

      const skip = (page - 1) * limit;
      const [items, total] = await Promise.all([
        AuditLog.find(filter)
          .populate('actorId', 'name email role')
          .sort({ at: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        AuditLog.countDocuments(filter),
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

module.exports = router;
