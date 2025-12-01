const Redis = require("ioredis");

let redisClient = null;

/**
 * Initialize Redis connection
 */
const initRedis = () => {
  try {
    const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      retryStrategy: (times) => {
        if (times > 3) {
          console.error("Redis connection failed after 3 retries");
          return null;
        }
        const delay = Math.min(times * 100, 2000);
        return delay;
      },
    });

    redisClient.on("connect", () => {
      console.log("✅ Redis connected successfully");
    });

    redisClient.on("error", (err) => {
      console.error("❌ Redis connection error:", err.message);
    });

    redisClient.on("ready", () => {
      console.log("✅ Redis is ready to accept commands");
    });
  } catch (error) {
    console.error("Failed to initialize Redis:", error);
  }
};

/**
 * Get Redis client instance
 */
const getRedisClient = () => {
  if (!redisClient) {
    console.warn("Redis client not initialized");
  }
  return redisClient;
};

/**
 * Check if Redis is available
 */
const isRedisAvailable = () => {
  return redisClient && redisClient.status === "ready";
};

module.exports = {
  initRedis,
  getRedisClient,
  isRedisAvailable,
};
