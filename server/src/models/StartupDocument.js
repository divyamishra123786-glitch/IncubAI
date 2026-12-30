const mongoose = require('mongoose');

const ALLOWED_DOCUMENT_MIMES = ['application/pdf', 'image/png', 'image/jpeg'];
const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;

const startupDocumentSchema = new mongoose.Schema(
  {
    startupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Startup',
      required: true,
    },
    uploadedById: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    storedName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    mimeType: {
      type: String,
      enum: ALLOWED_DOCUMENT_MIMES,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: MAX_DOCUMENT_BYTES,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

startupDocumentSchema.index({ startupId: 1, createdAt: -1 });

const StartupDocument = mongoose.model('StartupDocument', startupDocumentSchema);

module.exports = {
  StartupDocument,
  ALLOWED_DOCUMENT_MIMES,
  MAX_DOCUMENT_BYTES,
};
