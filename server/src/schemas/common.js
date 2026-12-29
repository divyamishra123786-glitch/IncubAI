const { z } = require('zod');

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

/**
 * Strips ASCII control characters (except newline/tab when allowed) from free text.
 *
 * @param {string} value
 * @param {boolean} [allowNewlines=false]
 * @returns {string}
 */
function stripControlChars(value, allowNewlines = false) {
  if (allowNewlines) {
    return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '');
  }
  return value.replace(/[\x00-\x1F\x7F]/g, ' ');
}

/**
 * Escapes RegExp special characters in user-supplied search strings.
 *
 * @param {string} text
 * @returns {string}
 */
function escapeRegex(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Strict trimmed string schema that rejects non-strings (preventing NoSQL operator injection).
 */
function safeString({ min = 1, max = 200, allowNewlines = false } = {}) {
  return z
    .string({
      required_error: 'String is required',
      invalid_type_error: 'Expected a string value',
    })
    .transform((s) => stripControlChars(s, allowNewlines).trim())
    .refine((s) => s.length >= min, { message: `Must be at least ${min} character(s)` })
    .refine((s) => s.length <= max, { message: `Must be at most ${max} character(s)` });
}

const optionalSafeString = (opts = {}) => safeString({ min: 0, ...opts }).optional();

const objectIdSchema = z
  .string({ invalid_type_error: 'Invalid identifier' })
  .trim()
  .regex(OBJECT_ID_REGEX, 'Invalid ObjectId format');

const emailSchema = z
  .string({ invalid_type_error: 'Email must be a string' })
  .trim()
  .toLowerCase()
  .max(160, 'Email too long')
  .email('Invalid email address');

const reasonSchema = safeString({ min: 10, max: 500, allowNewlines: false });

const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

module.exports = {
  stripControlChars,
  escapeRegex,
  safeString,
  optionalSafeString,
  objectIdSchema,
  emailSchema,
  reasonSchema,
  paginationQuerySchema,
};
