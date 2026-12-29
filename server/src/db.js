const dns = require('dns');
const mongoose = require('mongoose');

/**
 * Connects to MongoDB using Mongoose with strict query sanitization.
 * Uses public DNS resolvers for mongodb+srv:// URIs when local DNS refuses SRV lookups.
 *
 * @param {string} uri
 * @returns {Promise<typeof mongoose>}
 */
async function connectDb(uri) {
  if (typeof uri === 'string' && uri.startsWith('mongodb+srv://')) {
    try {
      dns.setServers(['8.8.8.8', '1.1.1.1']);
    } catch {
      // Ignore if environment disallows overriding DNS servers
    }
  }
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
