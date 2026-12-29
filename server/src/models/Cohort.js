const mongoose = require('mongoose');

const cohortSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
      unique: true,
    },
    startsOn: {
      type: Date,
      required: true,
    },
    endsOn: {
      type: Date,
      required: true,
    },
    status: {
      type: String,
      enum: ['open', 'running', 'closed'],
      default: 'open',
    },
    budget: {
      fundingINR: { type: Number, required: true, min: 0, max: 1e11 },
      mentorSlots: { type: Number, required: true, min: 0, max: 500 },
      seats: { type: Number, required: true, min: 0, max: 1000 },
      labHours: { type: Number, required: true, min: 0, max: 100000 },
      cloudCreditsINR: { type: Number, required: true, min: 0, max: 1e10 },
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

cohortSchema.index({ status: 1, startsOn: -1 });

const Cohort = mongoose.model('Cohort', cohortSchema);

module.exports = { Cohort };
