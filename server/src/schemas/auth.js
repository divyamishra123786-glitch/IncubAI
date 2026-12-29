const { z } = require('zod');
const { safeString, emailSchema } = require('./common');

const passwordSchema = z
  .string({ invalid_type_error: 'Password must be a string' })
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must be at most 128 characters');

const signupSchema = z
  .object({
    name: safeString({ min: 2, max: 100 }),
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string({ invalid_type_error: 'Password must be a string' }).min(1).max(128),
  })
  .strict();

const changePasswordSchema = z
  .object({
    currentPassword: z.string({ invalid_type_error: 'Password must be a string' }).min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict();

const deleteMeSchema = z
  .object({
    password: z.string({ invalid_type_error: 'Password must be a string' }).min(1).max(128),
  })
  .strict();

const signupMentorSchema = z
  .object({
    name: safeString({ min: 2, max: 100 }),
    email: emailSchema,
    password: passwordSchema,
    inviteCode: safeString({ min: 8, max: 64 }),
    skills: z.array(safeString({ min: 1, max: 40 })).max(20).optional().default([]),
    capacityStartups: z.number().int().min(1).max(20).optional().default(3),
  })
  .strict();

module.exports = {
  signupSchema,
  loginSchema,
  changePasswordSchema,
  deleteMeSchema,
  signupMentorSchema,
};
