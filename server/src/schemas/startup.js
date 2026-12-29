const { z } = require('zod');
const { SECTORS, STAGES, STARTUP_STATUSES } = require('../models/Startup');
const {
  safeString,
  objectIdSchema,
  paginationQuerySchema,
  reasonSchema,
} = require('./common');

const PROTECTED_ATTRIBUTE_KEYS = new Set([
  'gender',
  'religion',
  'caste',
  'nationality',
  'region',
  'age',
  'college',
  'institute',
  'collegename',
  'institutename',
]);

const startupFieldsSchema = z
  .object({
    cohortId: objectIdSchema,
    name: safeString({ min: 2, max: 120 }),
    sector: z.enum(SECTORS),
    stage: z.enum(STAGES),
    tagline: safeString({ min: 0, max: 280 }).optional().default(''),
    teamSize: z.number().int().min(1).max(200).optional().default(1),
    founderExperienceYears: z.number().min(0).max(60).optional().default(0),
    priorStartups: z.number().int().min(0).max(20).optional().default(0),
    hasTechCofounder: z.boolean().optional().default(false),
    hasPrototype: z.boolean().optional().default(false),
    hasIP: z.boolean().optional().default(false),
    monthlyRevenueINR: z.number().min(0).max(1e11).optional().default(0),
    monthlyBurnINR: z.number().min(0).max(1e11).optional().default(0),
    cashOnHandINR: z.number().min(0).max(1e11).optional().default(0),
    customers: z.number().int().min(0).max(1e9).optional().default(0),
    monthlyGrowthPct: z.number().min(-100).max(1000).optional().default(0),
    marketSizeCroresINR: z.number().min(0).max(1e8).optional().default(0),
    fundingRequestedINR: z.number().min(0).max(1e10).optional().default(0),
    needs: z.array(safeString({ min: 1, max: 40 })).max(15).optional().default([]),
  })
  .strict();

const updateStartupDraftSchema = startupFieldsSchema
  .omit({ cohortId: true })
  .partial()
  .strict();

const listStartupsQuerySchema = paginationQuerySchema.extend({
  cohortId: objectIdSchema.optional(),
  sector: z.enum(SECTORS).optional(),
  stage: z.enum(STAGES).optional(),
  status: z.enum(STARTUP_STATUSES).optional(),
  search: safeString({ min: 1, max: 80 }).optional(),
  sort: z.enum(['newest', 'oldest', 'name', 'revenue']).optional().default('newest'),
});

const startupIdParamSchema = z.object({
  id: objectIdSchema,
});

const assignReviewersSchema = z
  .object({
    reviewerIds: z.array(objectIdSchema).min(1).max(10),
  })
  .strict();

const decisionSchema = z
  .object({
    outcome: z.enum(['accept', 'waitlist', 'reject']),
    reason: reasonSchema,
  })
  .strict();

/**
 * Checks that a submitted startup has all required narrative and financial completeness.
 *
 * @param {object} startup
 * @returns {string[]} List of missing or invalid fields
 */
function checkStartupCompleteness(startup) {
  const missing = [];
  if (!startup.name || startup.name.trim().length < 2) missing.push('name');
  if (!startup.tagline || startup.tagline.trim().length < 10) missing.push('tagline (min 10 chars)');
  if (!startup.teamSize || startup.teamSize < 1) missing.push('teamSize');
  if (startup.marketSizeCroresINR <= 0) missing.push('marketSizeCroresINR');
  if (!Array.isArray(startup.needs) || startup.needs.length === 0) missing.push('needs');
  return missing;
}

function hasProtectedAttribute(body) {
  if (!body || typeof body !== 'object') return null;
  for (const key of Object.keys(body)) {
    if (PROTECTED_ATTRIBUTE_KEYS.has(key.toLowerCase())) {
      return key;
    }
  }
  return null;
}

module.exports = {
  startupFieldsSchema,
  updateStartupDraftSchema,
  listStartupsQuerySchema,
  startupIdParamSchema,
  assignReviewersSchema,
  decisionSchema,
  checkStartupCompleteness,
  hasProtectedAttribute,
};
