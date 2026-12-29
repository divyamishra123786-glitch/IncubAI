const mongoose = require('mongoose');

const SECTORS = [
  'fintech',
  'edtech',
  'health',
  'agri',
  'saas',
  'ecommerce',
  'deeptech',
  'climate',
  'other',
];

const STAGES = ['idea', 'prototype', 'mvp', 'revenue'];

const STARTUP_STATUSES = [
  'draft',
  'submitted',
  'in-review',
  'accepted',
  'waitlisted',
  'rejected',
  'graduated',
  'exited',
];

const startupSchema = new mongoose.Schema(
  {
    cohortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cohort',
      required: true,
    },
    founderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    sector: {
      type: String,
      enum: SECTORS,
      required: true,
    },
    stage: {
      type: String,
      enum: STAGES,
      required: true,
    },
    tagline: {
      type: String,
      trim: true,
      maxlength: 280,
      default: '',
    },
    teamSize: { type: Number, min: 1, max: 200, default: 1 },
    founderExperienceYears: { type: Number, min: 0, max: 60, default: 0 },
    priorStartups: { type: Number, min: 0, max: 20, default: 0 },
    hasTechCofounder: { type: Boolean, default: false },
    hasPrototype: { type: Boolean, default: false },
    hasIP: { type: Boolean, default: false },
    monthlyRevenueINR: { type: Number, min: 0, max: 1e11, default: 0 },
    monthlyBurnINR: { type: Number, min: 0, max: 1e11, default: 0 },
    cashOnHandINR: { type: Number, min: 0, max: 1e11, default: 0 },
    customers: { type: Number, min: 0, max: 1e9, default: 0 },
    monthlyGrowthPct: { type: Number, min: -100, max: 1000, default: 0 },
    marketSizeCroresINR: { type: Number, min: 0, max: 1e8, default: 0 },
    fundingRequestedINR: { type: Number, min: 0, max: 1e10, default: 0 },
    needs: {
      type: [String],
      default: [],
    },
    reviewerIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
      default: [],
    },
    status: {
      type: String,
      enum: STARTUP_STATUSES,
      default: 'draft',
    },
    decision: {
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      at: { type: Date, default: null },
      outcome: { type: String, enum: ['accepted', 'waitlisted', 'rejected', null], default: null },
      reason: { type: String, maxlength: 500, default: null },
    },
    flags: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

startupSchema.index({ cohortId: 1, status: 1 });
startupSchema.index({ founderId: 1 });
startupSchema.index({ reviewerIds: 1 });
startupSchema.index({ sector: 1, stage: 1 });

const Startup = mongoose.model('Startup', startupSchema);

module.exports = {
  Startup,
  SECTORS,
  STAGES,
  STARTUP_STATUSES,
};
