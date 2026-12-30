const mongoose = require('mongoose');

const APPLICATION_STATUSES = ['submitted', 'under-review', 'accepted', 'declined', 'withdrawn'];

const fundingApplicationSchema = new mongoose.Schema(
  {
    opportunityId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'FundingOpportunity',
      required: true,
    },
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
    },
    amountRequestedINR: {
      type: Number,
      required: true,
      min: 0,
      max: 1e10,
    },
    coverNote: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: 'submitted',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

fundingApplicationSchema.index({ opportunityId: 1, startupId: 1 }, { unique: true });
fundingApplicationSchema.index({ startupId: 1, status: 1 });

const FundingApplication = mongoose.model('FundingApplication', fundingApplicationSchema);

module.exports = {
  FundingApplication,
  APPLICATION_STATUSES,
};
