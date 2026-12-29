/**
 * Operational application error with HTTP status and machine-readable code.
 */
class AppError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} code Stable error code
   * @param {string} message Safe user-facing message
   */
  constructor(status, code, message) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
  }
}

function badRequest(message = 'Invalid request', code = 'BAD_REQUEST') {
  return new AppError(400, code, message);
}

function unauthorized(message = 'Authentication required', code = 'UNAUTHORIZED') {
  return new AppError(401, code, message);
}

function forbidden(message = 'Forbidden', code = 'FORBIDDEN') {
  return new AppError(403, code, message);
}

function notFound(message = 'Resource not found', code = 'NOT_FOUND') {
  return new AppError(404, code, message);
}

function conflict(message = 'Conflict', code = 'CONFLICT') {
  return new AppError(409, code, message);
}

function tooManyRequests(message = 'Too many requests, please try again later', code = 'RATE_LIMITED') {
  return new AppError(429, code, message);
}

module.exports = {
  AppError,
  badRequest,
  unauthorized,
  forbidden,
  notFound,
  conflict,
  tooManyRequests,
};
