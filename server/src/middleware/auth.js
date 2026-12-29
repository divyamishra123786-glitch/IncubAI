const jwt = require('jsonwebtoken');
const { User } = require('../models/User');
const { unauthorized } = require('../utils/errors');

/**
 * Signs a 7-day JWT containing user id, role, and tokenVersion.
 */
function signAuthToken(user, config) {
  return jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

/**
 * Sets the httpOnly SameSite=Lax JWT cookie on the response.
 */
function setAuthCookie(res, token, config) {
  res.cookie(config.cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

/**
 * Clears the authentication cookie.
 */
function clearAuthCookie(res, config) {
  res.clearCookie(config.cookieName, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.isProd,
    path: '/',
  });
}

/**
 * Authenticates requests via httpOnly JWT cookie and verifies tokenVersion against the database.
 */
async function requireAuth(req, _res, next) {
  try {
    const config = req.app.locals.config;
    const token = req.cookies && req.cookies[config.cookieName];
    if (!token || typeof token !== 'string') {
      return next(unauthorized('Authentication required'));
    }

    let payload;
    try {
      payload = jwt.verify(token, config.jwtSecret);
    } catch (_err) {
      return next(unauthorized('Invalid or expired session'));
    }

    const user = await User.findById(payload.sub);
    if (!user || user.tokenVersion !== payload.tokenVersion) {
      return next(unauthorized('Session has been invalidated'));
    }

    req.user = {
      id: String(user._id),
      role: user.role,
      name: user.name,
      email: user.email,
      tokenVersion: user.tokenVersion,
    };
    req.userDoc = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  signAuthToken,
  setAuthCookie,
  clearAuthCookie,
  requireAuth,
};
