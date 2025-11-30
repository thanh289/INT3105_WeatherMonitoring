const { getRedisClient } = require("./redis");
const cacheMetrics = require("../utils/cacheMetrics");

// Default TTL configurations (in seconds)
// Aligned with cronjob schedule (15 minutes)
const DEFAULT_TTL = parseInt(process.env.CACHE_TTL_SECONDS || "900", 10);

const TTL_CONFIG = {
  weather: DEFAULT_TTL, // 15 minutes - matches cronjob schedule
  summary: 900, // 15 minutes - daily summary updates with cronjob
  summaries: 1800, // 30 minutes - historical data
  cities: 3600, // 60 minutes - city list rarely changes
};

/**
 * @description Get TTL for a specific cache key
 * @param {string} key - Cache key
 * @returns {number} TTL in seconds
 */
function getTTL(key) {
  // Determine TTL based on key prefix
  if (key.startsWith("summary:")) return TTL_CONFIG.summary;
  if (key.startsWith("summaries:")) return TTL_CONFIG.summaries;
  if (key.startsWith("cities:")) return TTL_CONFIG.cities;
  return TTL_CONFIG.weather; // default for weather data
}

async function getFromCache(key) {
  const cacheKey = key.startsWith("weather:") ? key : `cache:${key}`;
  const redis = getRedisClient();

  // Try Redis Cache
  if (redis) {
    try {
      const cachedData = await redis.get(cacheKey);
      if (cachedData) {
        cacheMetrics.incrementHit();
        console.log(`Cache HIT: ${key}`);
        const parsed = JSON.parse(cachedData);
        if (parsed && typeof parsed === "object") {
          parsed._from_redis_cache = true;
        }
        return parsed;
      }
    } catch (redisErr) {
      console.warn(`Redis read error for ${key}:`, redisErr.message);
    }
  }

  // Cache miss
  cacheMetrics.incrementMiss();
  return null;
}

async function writeToCache(key, data, customTTL = null) {
  const cacheKey = key.startsWith("weather:") ? key : `cache:${key}`;
  const ttl = customTTL || getTTL(key);
  const redis = getRedisClient();

  if (redis) {
    try {
      await redis.setex(cacheKey, ttl, JSON.stringify(data));
    } catch (redisErr) {
    }
  }
}

async function invalidateCache(key) {
  const cacheKey = key.startsWith("weather:") ? key : `cache:${key}`;
  const redis = getRedisClient();
  if (redis) {
    try {
      await redis.del(cacheKey);
    } catch (redisErr) {
    }
  }
}

async function getCachedOrFetch(key, fetchFunction) {
  const cachedData = await getFromCache(key);
  if (cachedData) {
    return cachedData;
  }

  const data = await fetchFunction();

  writeToCache(key, data).catch((err) => {
    console.warn(`Background cache write failed for ${key}:`, err.message);
  });

  return data;
}

function getCacheMetrics() {
  return cacheMetrics.getMetrics();
}

function resetCacheMetrics() {
  cacheMetrics.resetMetrics();
}

module.exports = {
  getFromCache,
  writeToCache,
  invalidateCache,
  getCachedOrFetch,
  getCacheMetrics,
  resetCacheMetrics,
};
