const { AppError } = require('../utils/errors');

/**
 * 404 handler for unmatched API routes.
 */
function notFoundHandler(req, res) {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'Endpoint not found',
    },
  });
}

/**
 * Central Express error handler.
 * Always emits `{ error: { code, message } }` and never leaks stack traces in production.
 */
function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
  }

  // Malformed JSON body
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  }

  // Payload too large
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({
      error: {
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds size limit',
      },
    });
  }

  // Mongoose duplicate key
  if (err && err.code === 11000) {
    return res.status(409).json({
      error: {
        code: 'DUPLICATE_KEY',
        message: 'A record with that unique value already exists',
      },
    });
  }

  // Mongoose validation or cast error
  if (err && (err.name === 'ValidationError' || err.name === 'CastError')) {
    return res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: err.message || 'Validation failed',
      },
    });
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd && process.env.NODE_ENV !== 'test') {
    console.error('[IncubAI Error]', err);
  }

  return res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: isProd ? 'An unexpected error occurred' : err.message || 'Internal server error',
    },
  });
}

module.exports = { notFoundHandler, errorHandler };
