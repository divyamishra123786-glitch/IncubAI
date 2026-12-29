const express = require('express');
const mongoose = require('mongoose');
const { User, hashPassword, verifyPassword, DUMMY_PASSWORD_HASH } = require('../models/User');
const {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
} = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authRateLimiter, writeRateLimiter } = require('../middleware/rateLimit');
const {
  signupSchema,
  loginSchema,
  changePasswordSchema,
  deleteMeSchema,
} = require('../schemas/auth');
const { conflict, unauthorized, forbidden } = require('../utils/errors');

const router = express.Router();

router.post(
  '/auth/signup',
  authRateLimiter,
  validate({ body: signupSchema }),
  async (req, res, next) => {
    try {
      const config = req.app.locals.config;
      const { name, email, password } = req.body;

      const existing = await User.findOne({ email });
      if (existing) {
        return next(conflict('An account with this email already exists', 'EMAIL_EXISTS'));
      }

      const role = config.adminEmails.has(email) ? 'admin' : 'founder';
      const passwordHash = await hashPassword(password);

      const user = await User.create({
        name,
        email,
        passwordHash,
        role,
      });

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

router.post(
  '/auth/login',
  authRateLimiter,
  validate({ body: loginSchema }),
  async (req, res, next) => {
    try {
      const config = req.app.locals.config;
      const { email, password } = req.body;

      const user = await User.findOne({ email }).select('+passwordHash');
      if (!user) {
        // Constant-time dummy bcrypt compare to prevent timing-based email enumeration
        await verifyPassword(password, DUMMY_PASSWORD_HASH);
        return next(unauthorized('Invalid email or password', 'INVALID_CREDENTIALS'));
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        return next(unauthorized('Invalid email or password', 'INVALID_CREDENTIALS'));
      }

      const token = signAuthToken(user, config);
      setAuthCookie(res, token, config);

      return res.json({
        user: user.toSafeJSON(),
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/auth/logout', (req, res) => {
  clearAuthCookie(res, req.app.locals.config);
  res.json({ ok: true });
});

router.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: req.userDoc.toSafeJSON() });
});

router.post(
  '/auth/change-password',
  requireAuth,
  writeRateLimiter,
  validate({ body: changePasswordSchema }),
  async (req, res, next) => {
    try {
      const config = req.app.locals.config;
      const { currentPassword, newPassword } = req.body;

      const user = await User.findById(req.user.id).select('+passwordHash');
      if (!user) {
        return next(unauthorized('Session invalid'));
      }

      const valid = await verifyPassword(currentPassword, user.passwordHash);
      if (!valid) {
        return next(unauthorized('Current password is incorrect', 'INVALID_CREDENTIALS'));
      }

      user.passwordHash = await hashPassword(newPassword);
      user.tokenVersion += 1;
      await user.save();

      const token = signAuthToken(user, config);
      setAuthCookie(res, token, config);

      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  }
);

router.post('/auth/logout-all', requireAuth, writeRateLimiter, async (req, res, next) => {
  try {
    await User.updateOne({ _id: req.user.id }, { $inc: { tokenVersion: 1 } });
    clearAuthCookie(res, req.app.locals.config);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

router.delete(
  '/me',
  requireAuth,
  writeRateLimiter,
  validate({ body: deleteMeSchema }),
  async (req, res, next) => {
    try {
      const config = req.app.locals.config;
      const { password } = req.body;

      const user = await User.findById(req.user.id).select('+passwordHash');
      if (!user) {
        return next(unauthorized('Session invalid'));
      }

      const valid = await verifyPassword(password, user.passwordHash);
      if (!valid) {
        return next(unauthorized('Password is incorrect', 'INVALID_CREDENTIALS'));
      }

      // Admins cannot delete themselves while they own cohorts
      if (user.role === 'admin' && mongoose.models.Cohort) {
        const ownsCohort = await mongoose.models.Cohort.exists({ createdBy: user._id });
        if (ownsCohort) {
          return next(
            forbidden('Admin cannot delete account while owning cohorts', 'ADMIN_OWNS_COHORTS')
          );
        }
      }

      // Cascade delete founder's startup data (startups, KPIs, evaluations)
      if (user.role === 'founder' && mongoose.models.Startup) {
        const startups = await mongoose.models.Startup.find({ founderId: user._id }).select('_id');
        const startupIds = startups.map((s) => s._id);
        if (startupIds.length > 0) {
          if (mongoose.models.KpiReport) {
            await mongoose.models.KpiReport.deleteMany({ startupId: { $in: startupIds } });
          }
          if (mongoose.models.Evaluation) {
            await mongoose.models.Evaluation.deleteMany({ startupId: { $in: startupIds } });
          }
          await mongoose.models.Startup.deleteMany({ _id: { $in: startupIds } });
        }
      }

      await User.deleteOne({ _id: user._id });
      clearAuthCookie(res, config);

      return res.json({ ok: true });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
