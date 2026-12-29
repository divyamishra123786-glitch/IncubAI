const path = require('path');
const dotenv = require('dotenv');

/**
 * Loads and validates runtime configuration from environment variables.
 * Throws if required security or database settings are missing or invalid.
 *
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {object} Validated configuration object
 */
function loadConfig(env = process.env) {
  if (env === process.env && env.NODE_ENV !== 'test') {
    dotenv.config({ path: path.resolve(process.cwd(), '.env') });
  }

  const nodeEnv = env.NODE_ENV || 'development';
  const port = Number.parseInt(env.PORT || '4000', 10);
  const mongoUri = (env.MONGODB_URI || '').trim();
  const jwtSecret = env.JWT_SECRET || '';

  if (!mongoUri) {
    throw new Error('Configuration error: MONGODB_URI is required.');
  }
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('Configuration error: JWT_SECRET must be at least 32 characters long.');
  }
  if (!Number.isFinite(port) || port <= 0 || port > 65535) {
    throw new Error('Configuration error: PORT must be a valid TCP port.');
  }

  const adminEmails = (env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

  const rawTrustProxy = (env.TRUST_PROXY || '0').trim();
  const trustProxy =
    rawTrustProxy === 'true'
      ? true
      : rawTrustProxy === 'false'
        ? false
        : Number.isNaN(Number(rawTrustProxy))
          ? rawTrustProxy
          : Number(rawTrustProxy);

  const llmProvider = (env.LLM_PROVIDER || 'template').trim().toLowerCase();
  const geminiApiKey = (env.GEMINI_API_KEY || '').trim();
  const geminiModel = (env.GEMINI_MODEL || 'gemini-2.0-flash').trim();

  return Object.freeze({
    nodeEnv,
    isProd: nodeEnv === 'production',
    isTest: nodeEnv === 'test',
    port,
    mongoUri,
    jwtSecret,
    jwtExpiresIn: '7d',
    cookieName: 'incubai_token',
    adminEmails: new Set(adminEmails),
    trustProxy,
    llmProvider: llmProvider === 'gemini' && geminiApiKey ? 'gemini' : 'template',
    geminiApiKey,
    geminiModel,
    limits: Object.freeze({
      cohorts: 20,
      startups: 300,
      kpis: 2000,
      historical: 5000,
    }),
  });
}

module.exports = { loadConfig };
