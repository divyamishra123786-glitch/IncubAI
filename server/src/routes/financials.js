const express = require('express');
const { z } = require('zod');
const { calculateFinancials } = require('../engines/financials');
const { requireAuth } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();

const calculateSchema = z
  .object({
    price: z.number().min(0).max(1e9),
    units: z.number().min(0).max(1e9),
    fixedCost: z.number().min(0).max(1e11),
    variableCost: z.number().min(0).max(1e9),
    previousRevenue: z.number().min(0).max(1e12).nullable().optional(),
  })
  .strict();

router.post(
  '/financials/calculate',
  requireAuth,
  validate({ body: calculateSchema }),
  (req, res) => {
    const result = calculateFinancials(req.body);
    return res.json({ financials: result });
  }
);

module.exports = router;
