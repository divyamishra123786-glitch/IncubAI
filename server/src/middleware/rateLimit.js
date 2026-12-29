const rateLimit = require('express-rate-limit');

function createLimiter({ windowMs, max, keyGenerator, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    keyGenerator,
    skip: (req) => Boolean(req.app.locals.disableRateLimit),
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMITED',
          message,
        },
      });
    },
  });
}

/**
 * Auth endpoints: 10 requests per 15 minutes per IP.
 */
const authRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: 'Too many authentication attempts, please try again later',
});

/**
 * Authenticated write endpoints: 120 requests per minute per user (or IP).
 */
const writeRateLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: 120,
  keyGenerator: (req) => (req.user ? `user:${req.user.id}` : `ip:${req.ip}`),
  message: 'Too many write requests, please slow down',
});

/**
 * AI narrative summary endpoint: 10 requests per hour per user.
 */
const narrativeRateLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 10,
  keyGenerator: (req) => (req.user ? `narrative:${req.user.id}` : `narrative:${req.ip}`),
  message: 'Narrative summary limit reached (10 per hour)',
});

module.exports = {
  authRateLimiter,
  writeRateLimiter,
  narrativeRateLimiter,
};
