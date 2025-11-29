const Redis = require("ioredis");

let redisClient = null;

/**
 * @description Initialize Redis client with connection handling
 * Supports both local Redis and cloud Redis (e.g., Redis Cloud, Upstash)
 */
const initRedis = () => {
  const redisUrl = process.env.REDIS_URL || "redis://localhost:6379";

  try {
    redisClient = new Redis(redisUrl, {
      maxRetriesPerRequest: 3,
      retryStrategy: (times) => {
        if (times > 3) {
          console.error("❌ Redis: Max retries reached, giving up");
          return null; // Stop retrying
        }
        const delay = Math.min(times * 200, 2000);
        console.log(`🔄 Redis: Retry attempt ${times}, waiting ${delay}ms`);
        return delay;
      },
      reconnectOnError: (err) => {
        console.error("Redis reconnect error:", err.message);
        return true; // Attempt reconnect
      },
    });

    redisClient.on("connect", () => {
      console.log("✅ Redis: Connected successfully");
    });

    redisClient.on("ready", () => {
      console.log("✅ Redis: Ready to accept commands");
    });

    redisClient.on("error", (err) => {
      console.error("❌ Redis Error:", err.message);
      // Don't crash the app if Redis fails
    });

    redisClient.on("close", () => {
      console.log("⚠️ Redis: Connection closed");
    });

    return redisClient;
  } catch (error) {
    console.error("❌ Redis: Failed to initialize:", error.message);
    return null;
  }
};

/**
 * @description Get Redis client instance
 * Returns null if Redis is not available (graceful degradation)
 */
const getRedisClient = () => {
  if (!redisClient) {
    console.warn("⚠️ Redis client not initialized");
  }
  return redisClient;
};

/**
 * @description Close Redis connection gracefully
 */
const closeRedis = async () => {
  if (redisClient) {
    await redisClient.quit();
    console.log("✅ Redis: Connection closed gracefully");
  }
};

module.exports = { initRedis, getRedisClient, closeRedis };
