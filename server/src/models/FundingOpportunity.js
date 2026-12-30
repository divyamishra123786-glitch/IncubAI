const mongoose = require('mongoose');
const { SECTORS } = require('./Startup');

const STAGE_RANKS = Object.freeze({
  idea: 1,
  prototype: 2,
  mvp: 3,
  revenue: 4,
});

const OPPORTUNITY_STATUSES = ['draft', 'open', 'closed'];

const fundingOpportunitySchema = new mongoose.Schema(
  {
    createdById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    sector: {
      type: String,
      enum: [...SECTORS, null],
      default: null,
    },
    minStageRank: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
    },
    maxStageRank: {
      type: Number,
      required: true,
      min: 1,
      max: 4,
    },
    minAmountINR: {
      type: Number,
      required: true,
      min: 0,
      max: 1e10,
    },
    maxAmountINR: {
      type: Number,
      required: true,
      min: 0,
      max: 1e10,
    },
    minScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    opensAt: {
      type: Date,
      required: true,
    },
    deadline: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: OPPORTUNITY_STATUSES,
      default: 'draft',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

fundingOpportunitySchema.index({ status: 1, deadline: 1 });

const FundingOpportunity = mongoose.model('FundingOpportunity', fundingOpportunitySchema);

module.exports = {
  FundingOpportunity,
  STAGE_RANKS,
  OPPORTUNITY_STATUSES,
};
