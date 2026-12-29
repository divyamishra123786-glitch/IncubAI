const { forbidden } = require('../utils/errors');

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Enforces custom-header CSRF protection on all state-changing requests.
 * Every POST, PUT, PATCH, and DELETE must include `X-Requested-With: incubai`,
 * and when a request has a body, `Content-Type` must be `application/json`.
 */
function csrfProtection(req, _res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const requestedWith = req.get('x-requested-with');
  if (requestedWith !== 'incubai') {
    return next(forbidden('Missing or invalid X-Requested-With header', 'CSRF_FAILED'));
  }

  const contentLength = Number(req.get('content-length') || '0');
  const hasBody =
    contentLength > 0 ||
    Boolean(req.get('transfer-encoding')) ||
    (req.body && typeof req.body === 'object' && Object.keys(req.body).length > 0);

  if (hasBody) {
    const contentType = (req.get('content-type') || '').toLowerCase();
    const isJson = contentType.startsWith('application/json');
    if (!isJson) {
      return next(forbidden('Content-Type must be application/json', 'CSRF_FAILED'));
    }
  }

  return next();
}

module.exports = { csrfProtection };
