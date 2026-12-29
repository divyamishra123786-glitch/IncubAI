const mongoose = require('mongoose');

const scoreField = {
  type: Number,
  required: true,
  min: 1,
  max: 5,
};

const evaluationSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
    },
    mentorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    scores: {
      team: scoreField,
      product: scoreField,
      market: scoreField,
      traction: scoreField,
      financial: scoreField,
      impact: scoreField,
    },
    comment: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

evaluationSchema.index({ startupId: 1, mentorId: 1 }, { unique: true });

const Evaluation = mongoose.model('Evaluation', evaluationSchema);

module.exports = { Evaluation };
