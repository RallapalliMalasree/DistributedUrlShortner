const redisClient = require('../db/redis');

// Cache entries expire after 1 hour (3600 seconds)
const TTL_SECONDS = 3600;

// Look up a short code in Redis cache
async function getCachedUrl(shortCode) {
  try {
    return await redisClient.get(`url:${shortCode}`);
  } catch (err) {
    console.error('Cache read error:', err.message);
    return null; // Graceful fallback to database
  }
}

// Store a short code → URL mapping in Redis
async function setCachedUrl(shortCode, originalUrl) {
  try {
    await redisClient.setEx(`url:${shortCode}`, TTL_SECONDS, originalUrl);
  } catch (err) {
    console.error('Cache write error:', err.message);
    // Non-fatal: DB still works without cache
  }
}

module.exports = { getCachedUrl, setCachedUrl };
