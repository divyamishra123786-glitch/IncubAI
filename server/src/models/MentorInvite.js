const crypto = require('crypto');
const mongoose = require('mongoose');

const mentorInviteSchema = new mongoose.Schema(
  {
    codeHash: {
      type: String,
      required: true,
      unique: true,
    },
    email: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 160,
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    usedAt: {
      type: Date,
      default: null,
    },
    usedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

mentorInviteSchema.index({ expiresAt: 1 });

function hashInviteCode(rawCode) {
  return crypto.createHash('sha256').update(String(rawCode).trim()).digest('hex');
}

function generateInviteCode() {
  return `MNT-${crypto.randomBytes(12).toString('hex').toUpperCase()}`;
}

const MentorInvite = mongoose.model('MentorInvite', mentorInviteSchema);

module.exports = {
  MentorInvite,
  hashInviteCode,
  generateInviteCode,
};
