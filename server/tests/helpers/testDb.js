const { MongoMemoryServer } = require('mongodb-memory-server');
const mongoose = require('mongoose');
const { loadConfig } = require('../../src/config');
const { createApp } = require('../../src/app');

let mongod = null;

async function setupTestApp(extraEnv = {}) {
  if (!mongod) {
    mongod = await MongoMemoryServer.create();
  }
  const uri = mongod.getUri();
  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }

  const config = loadConfig({
    NODE_ENV: 'test',
    PORT: '4000',
    MONGODB_URI: uri,
    JWT_SECRET: 'test-secret-that-is-at-least-32-characters-long',
    ADMIN_EMAILS: 'admin@incubai.test',
    TRUST_PROXY: '0',
    ...extraEnv,
  });

  const app = createApp(config);
  app.locals.disableRateLimit = true;
  return { app, config };
}

async function clearDatabase() {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

async function teardownTestApp() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (mongod) {
    await mongod.stop();
    mongod = null;
  }
}

module.exports = {
  setupTestApp,
  clearDatabase,
  teardownTestApp,
};
