const mongoose = require('mongoose');

const evaluationCommentSchema = new mongoose.Schema(
  {
    evaluationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Evaluation',
      required: true,
    },
    authorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    authorRole: {
      type: String,
      enum: ['founder', 'mentor', 'admin'],
      required: true,
    },
    body: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

evaluationCommentSchema.index({ evaluationId: 1, createdAt: 1 });

const EvaluationComment = mongoose.model('EvaluationComment', evaluationCommentSchema);

module.exports = { EvaluationComment };
