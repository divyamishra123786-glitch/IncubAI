const { z } = require('zod');
const { safeString, objectIdSchema } = require('./common');

const budgetSchema = z
  .object({
    fundingINR: z.number().min(0).max(1e11),
    mentorSlots: z.number().int().min(0).max(500),
    seats: z.number().int().min(0).max(1000),
    labHours: z.number().int().min(0).max(100000),
    cloudCreditsINR: z.number().min(0).max(1e10),
  })
  .strict();

const createCohortSchema = z
  .object({
    name: safeString({ min: 2, max: 120 }),
    startsOn: z.coerce.date(),
    endsOn: z.coerce.date(),
    status: z.enum(['open', 'running', 'closed']).default('open'),
    budget: budgetSchema,
  })
  .strict()
  .refine((d) => d.endsOn > d.startsOn, {
    message: 'endsOn must be after startsOn',
    path: ['endsOn'],
  });

const updateCohortSchema = z
  .object({
    name: safeString({ min: 2, max: 120 }).optional(),
    startsOn: z.coerce.date().optional(),
    endsOn: z.coerce.date().optional(),
    status: z.enum(['open', 'running', 'closed']).optional(),
    budget: budgetSchema.optional(),
  })
  .strict();

const cohortIdParamSchema = z.object({
  id: objectIdSchema,
});

module.exports = {
  budgetSchema,
  createCohortSchema,
  updateCohortSchema,
  cohortIdParamSchema,
};
