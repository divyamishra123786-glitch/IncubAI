const express = require('express');
const { z } = require('zod');
const { HistoricalRecord } = require('../models/HistoricalRecord');
const { AuditLog } = require('../models/AuditLog');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { parseCsv } = require('../utils/csv');
const { badRequest } = require('../utils/errors');

const router = express.Router();

const REQUIRED_FIELDS = [
  'teamSize',
  'founderExperienceYears',
  'priorStartups',
  'hasTechCofounder',
  'hasPrototype',
  'hasIP',
  'monthlyRevenueINR',
  'monthlyBurnINR',
  'cashOnHandINR',
  'customers',
  'monthlyGrowthPct',
  'marketSizeCroresINR',
  'outcome',
];

const importSchema = z
  .object({
    csv: z.string().min(10).max(1024 * 1024),
    mapping: z.record(z.string().max(64), z.string().max(64)).optional(),
  })
  .strict();

function parseBoolean01(val) {
  const s = String(val ?? '').trim().toLowerCase();
  if (s === '1' || s === 'true' || s === 'yes') return 1;
  if (s === '0' || s === 'false' || s === 'no') return 0;
  return null;
}

router.post(
  '/historical/import',
  requireAuth,
  requireRole('admin'),
  writeRateLimiter,
  express.json({ limit: '1mb' }),
  validate({ body: importSchema }),
  async (req, res, next) => {
    try {
      const { csv, mapping = {} } = req.body;
      const { headers, rows } = parseCsv(csv);

      if (headers.length === 0 || rows.length === 0) {
        return next(badRequest('CSV must contain a header row and at least one data row', 'EMPTY_CSV'));
      }

      const limit = req.app.locals.config.limits.historical;
      const existingCount = await HistoricalRecord.countDocuments();
      if (existingCount + rows.length > limit) {
        return next(
          badRequest(
            `Import would exceed historical record limit of ${limit} (currently ${existingCount})`,
            'LIMIT_EXCEEDED'
          )
        );
      }

      const headerIndex = new Map();
      headers.forEach((h, idx) => headerIndex.set(h, idx));

      // Verify all required target fields are mapped or present in headers
      const fieldToColIdx = {};
      for (const field of [...REQUIRED_FIELDS, 'evaluationAverage']) {
        const colName = mapping[field] || field;
        if (headerIndex.has(colName)) {
          fieldToColIdx[field] = headerIndex.get(colName);
        }
      }

      const missingCols = REQUIRED_FIELDS.filter((f) => fieldToColIdx[f] === undefined);
      if (missingCols.length > 0) {
        return next(
          badRequest(`Missing required CSV columns: ${missingCols.join(', ')}`, 'MISSING_COLUMNS')
        );
      }

      const validDocs = [];
      const errors = [];

      rows.forEach((row, idx) => {
        const rowNum = idx + 2; // 1-indexed including header
        const getVal = (field) => {
          const colIdx = fieldToColIdx[field];
          return colIdx !== undefined ? (row[colIdx] || '').trim() : '';
        };

        const outcomeNum = Number(getVal('outcome'));
        if (outcomeNum !== 0 && outcomeNum !== 1) {
          errors.push({ row: rowNum, message: 'outcome must be 0 or 1' });
          return;
        }

        const teamSize = Number(getVal('teamSize'));
        const founderExperienceYears = Number(getVal('founderExperienceYears'));
        const priorStartups = Number(getVal('priorStartups'));
        const monthlyRevenueINR = Number(getVal('monthlyRevenueINR'));
        const monthlyBurnINR = Number(getVal('monthlyBurnINR'));
        const cashOnHandINR = Number(getVal('cashOnHandINR'));
        const customers = Number(getVal('customers'));
        const monthlyGrowthPct = Number(getVal('monthlyGrowthPct'));
        const marketSizeCroresINR = Number(getVal('marketSizeCroresINR'));

        const hasTechCofounder = parseBoolean01(getVal('hasTechCofounder'));
        const hasPrototype = parseBoolean01(getVal('hasPrototype'));
        const hasIP = parseBoolean01(getVal('hasIP'));

        if (
          !Number.isFinite(teamSize) ||
          teamSize < 1 ||
          !Number.isFinite(founderExperienceYears) ||
          founderExperienceYears < 0 ||
          !Number.isFinite(priorStartups) ||
          priorStartups < 0 ||
          !Number.isFinite(monthlyRevenueINR) ||
          monthlyRevenueINR < 0 ||
          !Number.isFinite(monthlyBurnINR) ||
          monthlyBurnINR < 0 ||
          !Number.isFinite(cashOnHandINR) ||
          cashOnHandINR < 0 ||
          !Number.isFinite(customers) ||
          customers < 0 ||
          !Number.isFinite(monthlyGrowthPct) ||
          !Number.isFinite(marketSizeCroresINR) ||
          marketSizeCroresINR < 0 ||
          hasTechCofounder === null ||
          hasPrototype === null ||
          hasIP === null
        ) {
          errors.push({ row: rowNum, message: 'Invalid numeric or boolean field value' });
          return;
        }

        const rawEval = getVal('evaluationAverage');
        let evaluationAverage = null;
        if (rawEval !== '') {
          const parsedEval = Number(rawEval);
          if (!Number.isFinite(parsedEval) || parsedEval < 1 || parsedEval > 5) {
            errors.push({ row: rowNum, message: 'evaluationAverage must be between 1 and 5' });
            return;
          }
          evaluationAverage = parsedEval;
        }

        validDocs.push({
          features: {
            teamSize,
            founderExperienceYears,
            priorStartups,
            hasTechCofounder,
            hasPrototype,
            hasIP,
            monthlyRevenueINR,
            monthlyBurnINR,
            cashOnHandINR,
            customers,
            monthlyGrowthPct,
            marketSizeCroresINR,
            evaluationAverage,
          },
          outcome: outcomeNum,
          source: 'imported',
        });
      });

      if (validDocs.length > 0) {
        await HistoricalRecord.insertMany(validDocs);
        await AuditLog.create({
          actorId: req.user.id,
          role: req.user.role,
          action: 'historical.import',
          targetType: 'HistoricalRecord',
          targetId: 'batch',
          summary: `Imported ${validDocs.length} historical records (${errors.length} skipped)`,
        });
      }

      return res.status(201).json({
        importedCount: validDocs.length,
        skippedCount: errors.length,
        errors,
        source: 'imported',
      });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
