const { loadConfig } = require('./config');
const { connectDb, disconnectDb } = require('./db');
const { createApp } = require('./app');

async function start() {
  let config;
  try {
    config = loadConfig();
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  await connectDb(config.mongoUri);
  const app = createApp(config);

  const server = app.listen(config.port, () => {
    console.log(`IncubAI server listening on port ${config.port} (${config.nodeEnv})`);
  });

  const shutdown = async (signal) => {
    console.log(`Received ${signal}, shutting down gracefully...`);
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Failed to start IncubAI server:', err);
    process.exit(1);
  });
}

module.exports = { start };
