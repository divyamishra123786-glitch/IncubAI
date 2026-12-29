const mongoose = require('mongoose');

const kpiReportSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
    },
    month: {
      type: String,
      required: true,
      match: /^\d{4}-(0[1-9]|1[0-2])$/,
    },
    revenueINR: { type: Number, required: true, min: 0, max: 1e11 },
    burnINR: { type: Number, required: true, min: 0, max: 1e11 },
    cashINR: { type: Number, required: true, min: 0, max: 1e11 },
    customers: { type: Number, required: true, min: 0, max: 1e9 },
    milestonesDone: { type: Number, required: true, min: 0, max: 500 },
    milestonesPlanned: { type: Number, required: true, min: 0, max: 500 },
    mentorSessions: { type: Number, required: true, min: 0, max: 200 },
    note: { type: String, trim: true, maxlength: 500, default: '' },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

kpiReportSchema.index({ startupId: 1, month: 1 }, { unique: true });

const KpiReport = mongoose.model('KpiReport', kpiReportSchema);

module.exports = { KpiReport };
