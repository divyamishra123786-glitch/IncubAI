const { z } = require('zod');
const { safeString, objectIdSchema } = require('./common');

const rubricScore = z.number().int().min(1).max(5);

const upsertEvaluationSchema = z
  .object({
    scores: z
      .object({
        team: rubricScore,
        product: rubricScore,
        market: rubricScore,
        traction: rubricScore,
        financial: rubricScore,
        impact: rubricScore,
      })
      .strict(),
    comment: safeString({ min: 0, max: 1000, allowNewlines: true }).optional().default(''),
  })
  .strict();

const startupIdParamSchema = z.object({
  id: objectIdSchema,
});

module.exports = {
  upsertEvaluationSchema,
  startupIdParamSchema,
};
