const mongoose = require('mongoose');

const allocationPlanSchema = new mongoose.Schema(
  {
    cohortId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Cohort',
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    status: {
      type: String,
      enum: ['draft', 'approved', 'superseded'],
      default: 'draft',
    },
    inputs: { type: mongoose.Schema.Types.Mixed, required: true },
    result: { type: mongoose.Schema.Types.Mixed, required: true },
    baselines: { type: mongoose.Schema.Types.Mixed, required: true },
    dataSource: { type: String, enum: ['synthetic', 'imported'], required: true },
    disclaimer: { type: String, required: true },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    approvalReason: {
      type: String,
      maxlength: 500,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

allocationPlanSchema.index({ cohortId: 1, status: 1, createdAt: -1 });

const AllocationPlan = mongoose.model('AllocationPlan', allocationPlanSchema);

module.exports = { AllocationPlan };
