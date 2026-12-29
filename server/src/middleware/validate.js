const { badRequest } = require('../utils/errors');

/**
 * Validates request body, query, and params against Zod schemas.
 * Replaces req.body / req.query / req.params with parsed, sanitized values.
 *
 * @param {{ body?: import('zod').ZodTypeAny, query?: import('zod').ZodTypeAny, params?: import('zod').ZodTypeAny }} schemas
 */
function validate(schemas) {
  return (req, _res, next) => {
    try {
      if (schemas.params) {
        const parsed = schemas.params.safeParse(req.params);
        if (!parsed.success) {
          return next(badRequest(formatZodError(parsed.error), 'VALIDATION_ERROR'));
        }
        req.params = parsed.data;
      }

      if (schemas.query) {
        const parsed = schemas.query.safeParse(req.query);
        if (!parsed.success) {
          return next(badRequest(formatZodError(parsed.error), 'VALIDATION_ERROR'));
        }
        req.query = parsed.data;
      }

      if (schemas.body) {
        const parsed = schemas.body.safeParse(req.body);
        if (!parsed.success) {
          return next(badRequest(formatZodError(parsed.error), 'VALIDATION_ERROR'));
        }
        req.body = parsed.data;
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

function formatZodError(zodError) {
  const issue = zodError.issues[0];
  if (!issue) return 'Validation failed';
  const path = issue.path && issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
  return `${path}${issue.message}`;
}

module.exports = { validate };
