const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const express = require('express');
const { z } = require('zod');
const {
  StartupDocument,
  ALLOWED_DOCUMENT_MIMES,
  MAX_DOCUMENT_BYTES,
} = require('../models/StartupDocument');
const { Startup } = require('../models/Startup');
const { requireAuth } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { validate } = require('../middleware/validate');
const { writeRateLimiter } = require('../middleware/rateLimit');
const { canViewStartup } = require('./startups');
const { objectIdSchema, safeString } = require('../schemas/common');
const { AppError, badRequest, notFound } = require('../utils/errors');

const router = express.Router();

const UPLOAD_DIR = path.resolve(process.cwd(), 'server', 'uploads');
const MIME_TO_EXT = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
};

const idParamSchema = z.object({ id: objectIdSchema });
const uploadDocSchema = z
  .object({
    originalName: safeString({ min: 1, max: 200 }),
    mimeType: z.enum(ALLOWED_DOCUMENT_MIMES),
    dataBase64: z.string().min(4).max(7 * 1024 * 1024),
  })
  .strict();

function hasValidMagicBytes(buf, mimeType) {
  if (!Buffer.isBuffer(buf)) return false;
  if (mimeType === 'application/pdf') {
    return buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return buf.length >= 8 && buf.subarray(0, 8).equals(sig);
  }
  if (mimeType === 'image/jpeg') {
    return buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  return false;
}

function sanitizeDownloadName(name) {
  return String(name || 'document')
    .replace(/["\\\r\n/]/g, '_')
    .slice(0, 120);
}

router.post(
  '/startups/:id/documents',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: idParamSchema, body: uploadDocSchema }),
  async (req, res, next) => {
    let writtenPath = null;
    try {
      const startup = await Startup.findById(req.params.id);
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Startup not found'));
      }
      if (startup.status !== 'draft') {
        return next(badRequest('Documents can only be uploaded to draft startups', 'NOT_A_DRAFT'));
      }

      const existingCount = await StartupDocument.countDocuments({ startupId: startup._id });
      if (existingCount >= 10) {
        return next(badRequest('Maximum 10 documents allowed per startup', 'DOCUMENT_LIMIT'));
      }

      const cleanB64 = req.body.dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      if (buf.length < 1) {
        return next(badRequest('Uploaded file is empty', 'EMPTY_FILE'));
      }
      if (buf.length > MAX_DOCUMENT_BYTES) {
        return next(new AppError(413, 'FILE_TOO_LARGE', 'Document exceeds 5 MB limit'));
      }
      if (!hasValidMagicBytes(buf, req.body.mimeType)) {
        return next(
          new AppError(415, 'UNSUPPORTED_FILE_SIGNATURE', 'File content does not match declared type')
        );
      }

      await fs.mkdir(UPLOAD_DIR, { recursive: true });
      const storedName = `${crypto.randomBytes(16).toString('hex')}${MIME_TO_EXT[req.body.mimeType]}`;
      writtenPath = path.join(UPLOAD_DIR, storedName);
      await fs.writeFile(writtenPath, buf, { flag: 'wx' });

      const doc = await StartupDocument.create({
        startupId: startup._id,
        uploadedById: req.user.id,
        originalName: req.body.originalName,
        storedName,
        mimeType: req.body.mimeType,
        sizeBytes: buf.length,
      });

      return res.status(201).json({
        document: {
          id: String(doc._id),
          startupId: String(doc.startupId),
          originalName: doc.originalName,
          mimeType: doc.mimeType,
          sizeBytes: doc.sizeBytes,
          createdAt: doc.createdAt,
        },
      });
    } catch (err) {
      if (writtenPath) {
        await fs.unlink(writtenPath).catch(() => {});
      }
      return next(err);
    }
  }
);

router.get(
  '/startups/:id/documents',
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const startup = await Startup.findById(req.params.id).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Startup not found'));
      }

      const docs = await StartupDocument.find({ startupId: startup._id })
        .select('-storedName')
        .sort({ createdAt: -1 })
        .lean();

      return res.json({
        documents: docs.map((d) => ({
          id: String(d._id),
          startupId: String(d.startupId),
          originalName: d.originalName,
          mimeType: d.mimeType,
          sizeBytes: d.sizeBytes,
          createdAt: d.createdAt,
        })),
      });
    } catch (err) {
      return next(err);
    }
  }
);

router.get(
  '/documents/:id/download',
  requireAuth,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await StartupDocument.findById(req.params.id).lean();
      if (!doc) {
        return next(notFound('Document not found'));
      }

      const startup = await Startup.findById(doc.startupId).lean();
      if (!startup || !canViewStartup(req.user, startup)) {
        return next(notFound('Document not found'));
      }

      const filePath = path.resolve(UPLOAD_DIR, doc.storedName);
      if (!filePath.startsWith(UPLOAD_DIR + path.sep)) {
        return next(notFound('Document not found'));
      }

      const data = await fs.readFile(filePath);
      res.setHeader('Content-Type', doc.mimeType);
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${sanitizeDownloadName(doc.originalName)}"`
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.send(data);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        return next(notFound('Document file not found'));
      }
      return next(err);
    }
  }
);

router.delete(
  '/documents/:id',
  requireAuth,
  requireRole('founder'),
  writeRateLimiter,
  validate({ params: idParamSchema }),
  async (req, res, next) => {
    try {
      const doc = await StartupDocument.findById(req.params.id);
      if (!doc) {
        return next(notFound('Document not found'));
      }

      const startup = await Startup.findById(doc.startupId).lean();
      if (!startup || String(startup.founderId) !== req.user.id) {
        return next(notFound('Document not found'));
      }
      if (startup.status !== 'draft') {
        return next(badRequest('Documents can only be deleted from draft startups', 'NOT_A_DRAFT'));
      }

      const storedName = doc.storedName;
      await StartupDocument.deleteOne({ _id: doc._id });

      const filePath = path.resolve(UPLOAD_DIR, storedName);
      if (filePath.startsWith(UPLOAD_DIR + path.sep)) {
        await fs.unlink(filePath).catch(() => {});
      }

      return res.status(204).end();
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
