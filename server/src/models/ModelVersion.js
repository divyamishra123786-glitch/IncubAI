const mongoose = require('mongoose');

const modelVersionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    trainedAt: { type: Date, default: Date.now },
    seed: { type: Number, required: true },
    datasetHash: { type: String, required: true },
    dataSource: { type: String, enum: ['synthetic', 'imported'], required: true },
    featureSpec: { type: [mongoose.Schema.Types.Mixed], required: true },
    weights: { type: [Number], required: true },
    intercept: { type: Number, required: true },
    scaler: {
      means: { type: [Number], required: true },
      stds: { type: [Number], required: true },
      evaluationImputeMean: { type: Number, default: 3.0 },
    },
    metrics: { type: mongoose.Schema.Types.Mixed, required: true },
    calibrationBins: { type: [mongoose.Schema.Types.Mixed], required: true },
    importances: { type: [mongoose.Schema.Types.Mixed], required: true },
    hyperparameters: { type: mongoose.Schema.Types.Mixed, required: true },
    convergence: { type: mongoose.Schema.Types.Mixed, default: null },
    disclaimer: { type: String, required: true },
    isActive: { type: Boolean, default: false },
  },
  {
    versionKey: false,
  }
);

modelVersionSchema.index({ isActive: 1 });
modelVersionSchema.index({ trainedAt: -1 });

const ModelVersion = mongoose.model('ModelVersion', modelVersionSchema);

module.exports = { ModelVersion };
