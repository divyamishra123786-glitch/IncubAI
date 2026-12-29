const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const BCRYPT_COST = 12;
// Precomputed valid bcrypt cost-12 hash for constant-time dummy comparison on unknown emails
const DUMMY_PASSWORD_HASH = '$2a$12$KIX9v8Y8z5P8j3v6q9w2Pe6h9K1m2n3o4p5q6r7s8t9u0v1w2x3y4';

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 160,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['founder', 'mentor', 'admin'],
      required: true,
      default: 'founder',
    },
    tokenVersion: {
      type: Number,
      default: 0,
      min: 0,
    },
    skills: {
      type: [String],
      default: [],
    },
    capacityStartups: {
      type: Number,
      default: 3,
      min: 0,
      max: 20,
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

userSchema.index({ role: 1 });

/**
 * Hashes a plaintext password using bcryptjs with cost 12.
 *
 * @param {string} password
 * @returns {Promise<string>}
 */
async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_COST);
}

/**
 * Verifies a plaintext password against a stored bcrypt hash.
 *
 * @param {string} password
 * @param {string} hash
 * @returns {Promise<boolean>}
 */
async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash || DUMMY_PASSWORD_HASH);
}

userSchema.methods.toSafeJSON = function toSafeJSON() {
  const base = {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    createdAt: this.createdAt,
  };
  if (this.role === 'mentor') {
    base.skills = this.skills || [];
    base.capacityStartups = this.capacityStartups;
  }
  return base;
};

const User = mongoose.model('User', userSchema);

module.exports = {
  User,
  BCRYPT_COST,
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyPassword,
};
