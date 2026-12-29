const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema(
  {
    at: {
      type: Date,
      default: Date.now,
      immutable: true,
    },
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    role: {
      type: String,
      enum: ['founder', 'mentor', 'admin'],
      required: true,
      immutable: true,
    },
    action: {
      type: String,
      required: true,
      maxlength: 80,
      immutable: true,
    },
    targetType: {
      type: String,
      required: true,
      maxlength: 60,
      immutable: true,
    },
    targetId: {
      type: String,
      required: true,
      maxlength: 80,
      immutable: true,
    },
    summary: {
      type: String,
      required: true,
      maxlength: 300,
      immutable: true,
    },
    reason: {
      type: String,
      maxlength: 500,
      default: null,
      immutable: true,
    },
    before: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
    after: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
      immutable: true,
    },
  },
  {
    versionKey: false,
  }
);

auditLogSchema.index({ at: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1 });
auditLogSchema.index({ action: 1 });

function rejectMutation() {
  throw new Error('AuditLog is append-only: updates and deletes are forbidden');
}

const BLOCKED_METHODS = [
  'updateOne',
  'updateMany',
  'replaceOne',
  'findOneAndUpdate',
  'findByIdAndUpdate',
  'deleteOne',
  'deleteMany',
  'findOneAndDelete',
  'findByIdAndDelete',
  'findOneAndRemove',
  'findByIdAndRemove',
];

for (const method of BLOCKED_METHODS) {
  auditLogSchema.pre(method, rejectMutation);
}

const AuditLog = mongoose.model('AuditLog', auditLogSchema);

// Also block direct model-level mutation helpers
for (const method of BLOCKED_METHODS) {
  AuditLog[method] = rejectMutation;
}

module.exports = { AuditLog };
