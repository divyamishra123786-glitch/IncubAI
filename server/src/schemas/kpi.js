const { z } = require('zod');
const { safeString, objectIdSchema } = require('./common');

function getCurrentYearMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

const monthSchema = z
  .string({ invalid_type_error: 'month must be a YYYY-MM string' })
  .trim()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'month must be in YYYY-MM format')
  .refine((m) => m <= getCurrentYearMonth(), {
    message: 'month cannot be in the future',
  });

const createKpiSchema = z
  .object({
    month: monthSchema,
    revenueINR: z.number().min(0).max(1e11),
    burnINR: z.number().min(0).max(1e11),
    cashINR: z.number().min(0).max(1e11),
    customers: z.number().int().min(0).max(1e9),
    milestonesDone: z.number().int().min(0).max(500),
    milestonesPlanned: z.number().int().min(0).max(500),
    mentorSessions: z.number().int().min(0).max(200),
    note: safeString({ min: 0, max: 500, allowNewlines: true }).optional().default(''),
  })
  .strict();

const updateKpiSchema = createKpiSchema.omit({ month: true }).partial().strict();

const kpiParamsSchema = z.object({
  id: objectIdSchema,
  kpiId: objectIdSchema,
});

const startupIdParamSchema = z.object({
  id: objectIdSchema,
});

module.exports = {
  createKpiSchema,
  updateKpiSchema,
  kpiParamsSchema,
  startupIdParamSchema,
};
