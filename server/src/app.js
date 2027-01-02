const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { csrfProtection } = require('./middleware/csrf');
const { notFoundHandler, errorHandler } = require('./middleware/errors');
const authRoutes = require('./routes/auth');
const mentorInviteRoutes = require('./routes/mentorInvites');
const cohortRoutes = require('./routes/cohorts');
const { router: startupRoutes } = require('./routes/startups');
const evaluationRoutes = require('./routes/evaluations');
const kpiRoutes = require('./routes/kpis');
const auditRoutes = require('./routes/audit');
const modelRoutes = require('./routes/models');
const historicalRoutes = require('./routes/historical');
const planRoutes = require('./routes/plans');
const reportRoutes = require('./routes/reports');
const financialRoutes = require('./routes/financials');
const documentRoutes = require('./routes/documents');
const opportunityRoutes = require('./routes/opportunities');

/**
 * Builds the Express application with security middleware, API routes, and error handling.
 *
 * @param {object} config Validated runtime configuration
 * @returns {import('express').Express}
 */
function createApp(config) {
  const app = express();

  app.locals.config = config;
  app.set('trust proxy', config.trustProxy);

  app.use(
    helmet({
      contentSecurityPolicy: config.isProd ? undefined : false,
    })
  );
  app.use(cookieParser());
  app.use('/api/historical/import', express.json({ limit: '1mb' }));
  app.use('/api/startups/:id/documents', express.json({ limit: '7mb' }));
  app.use((req, res, next) => {
    if (req.path === '/api/historical/import' || /^\/api\/startups\/[^/]+\/documents$/.test(req.path)) {
      return next();
    }
    return express.json({ limit: '100kb' })(req, res, next);
  });

  app.get('/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'incubai-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', csrfProtection);
  app.use('/api', authRoutes);
  app.use('/api', mentorInviteRoutes);
  app.use('/api', cohortRoutes);
  app.use('/api', startupRoutes);
  app.use('/api', evaluationRoutes);
  app.use('/api', kpiRoutes);
  app.use('/api', auditRoutes);
  app.use('/api', modelRoutes);
  app.use('/api', historicalRoutes);
  app.use('/api', planRoutes);
  app.use('/api', reportRoutes);
  app.use('/api', financialRoutes);
  app.use('/api', documentRoutes);
  app.use('/api', opportunityRoutes);

  // Serve built React frontend in production when client/dist exists
  const clientDist = path.resolve(process.cwd(), 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    app.use(express.static(clientDist));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path === '/health') {
        return next();
      }
      return res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = { createApp };
