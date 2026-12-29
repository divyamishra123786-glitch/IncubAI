const { forbidden, unauthorized } = require('../utils/errors');

/**
 * Restricts route access to users with one of the allowed roles.
 *
 * @param  {...('founder'|'mentor'|'admin')} allowedRoles
 */
function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles);
  return (req, _res, next) => {
    if (!req.user) {
      return next(unauthorized('Authentication required'));
    }
    if (!allowed.has(req.user.role)) {
      return next(forbidden('You do not have permission to perform this action', 'FORBIDDEN'));
    }
    return next();
  };
}

module.exports = { requireRole };
