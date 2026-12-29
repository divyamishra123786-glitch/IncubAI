const mongoose = require('mongoose');

const historicalRecordSchema = new mongoose.Schema(
  {
    features: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    outcome: {
      type: Number,
      enum: [0, 1],
      required: true,
    },
    source: {
      type: String,
      enum: ['synthetic', 'imported'],
      required: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

historicalRecordSchema.index({ source: 1 });

const HistoricalRecord = mongoose.model('HistoricalRecord', historicalRecordSchema);

module.exports = { HistoricalRecord };
