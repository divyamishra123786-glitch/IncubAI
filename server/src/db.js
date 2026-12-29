const mongoose = require('mongoose');

/**
 * Connects to MongoDB using Mongoose with strict query sanitization.
 *
 * @param {string} uri
 * @returns {Promise<typeof mongoose>}
 */
async function connectDb(uri) {
  mongoose.set('strictQuery', true);
  return mongoose.connect(uri);
}

/**
 * Gracefully closes the active MongoDB connection.
 *
 * @returns {Promise<void>}
 */
async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

module.exports = { connectDb, disconnectDb };
