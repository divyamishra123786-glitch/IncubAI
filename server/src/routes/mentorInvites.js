const express = require('express');
const { z } = require('zod');
const {
  MentorInvite,
  hashInviteCode,
  generateInviteCode,
} = require('../models/MentorInvite');
const { User, hashPassword } = require('../models/User');
const { requireAuth, signAuthToken, setAuthCookie } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { authRateLimiter, writeRateLimiter } = require('../middleware/rateLimit');
const { emailSchema } = require('../schemas/common');
const { signupMentorSchema } = require('../schemas/auth');
const { badRequest, conflict } = require('../utils/errors');

const router = express.Router();

const createInviteSchema = z
  .object({
    email: emailSchema.optional(),
  })
  .strict()
  .default({});

router.post(
  '/admin/mentor-invites',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  validate({ body: createInviteSchema }),
  async (req, res, next) => {
    try {
      const rawCode = generateInviteCode();
      const codeHash = hashInviteCode(rawCode);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

      const invite = await MentorInvite.create({
        codeHash,
        email: req.body.email || null,
        createdBy: req.user.id,
        expiresAt,
      });

      return res.status(201).json({
        invite: {
          id: String(invite._id),
          code: rawCode,
          email: invite.email,
          expiresAt: invite.expiresAt,
        },
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/admin/mentor-invites',
  requireAuth,
  requireRole('admin'),
  async (_req, res, next) => {
    try {
      const invites = await MentorInvite.find()
        .select('-codeHash')
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

      return res.json({
        invites: invites.map((inv) => ({
          id: String(inv._id),
          email: inv.email,
          expiresAt: inv.expiresAt,
          usedAt: inv.usedAt,
          usedBy: inv.usedBy ? String(inv.usedBy) : null,
          createdAt: inv.createdAt,
        })),
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/admin/mentors',
  requireAuth,
  requireRole('admin'),
  async (_req, res, next) => {
    try {
      const mentors = await User.find({ role: 'mentor' })
        .select('name email skills capacityStartups')
        .sort({ name: 1 })
        .lean();

      return res.json({
        mentors: mentors.map((m) => ({
          id: String(m._id),
          name: m.name,
          email: m.email,
          skills: m.skills || [],
          capacityStartups: m.capacityStartups ?? 3,
        })),
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post(
  '/auth/signup-mentor',
  authRateLimiter,
  validate({ body: signupMentorSchema }),
  async (req, res, next) => {
    try {
      const config = req.app.locals.config;
      const { name, email, password, inviteCode, skills, capacityStartups } = req.body;

      const codeHash = hashInviteCode(inviteCode);
      const invite = await MentorInvite.findOne({ codeHash });
      if (!invite || invite.usedAt || invite.expiresAt <= new Date()) {
        return next(badRequest('Invalid or expired mentor invitation code', 'INVALID_INVITE'));
      }

      if (invite.email && invite.email !== email) {
        return next(badRequest('Invitation code is restricted to a different email', 'INVALID_INVITE'));
      }

      const existing = await User.findOne({ email });
      if (existing) {
        return next(conflict('An account with this email already exists', 'EMAIL_EXISTS'));
      }

      const passwordHash = await hashPassword(password);
      const user = await User.create({
        name,
        email,
        passwordHash,
        role: 'mentor',
        skills,
        capacityStartups,
      });

      invite.usedAt = new Date();
      invite.usedBy = user._id;
      await invite.save();

      const token = signAuthToken(user, config);
      setAuthCookie(res, token, config);

      return res.status(201).json({
        user: user.toSafeJSON(),
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
