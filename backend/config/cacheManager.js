/**
 * Cache Manager - Implements Cache-Aside Pattern with Redis
 *
 * This module encapsulates all caching logic, providing a clean interface
 * for the service layer without polluting business logic.
 */

const { getRedisClient } = require("./redis");
const cacheMetrics = require("../utils/cacheMetrics");

// Default TTL configurations (in seconds)
const DEFAULT_TTL = parseInt(process.env.CACHE_TTL_SECONDS || "600", 10); // 10 minutes default

const TTL_CONFIG = {
  weather: DEFAULT_TTL, // 5 minutes - weather data changes frequently
  summary: 600, // 10 minutes - daily summary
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

/**
 * @description Get data from cache (Redis only)
 * Implements cache-aside read pattern
 *
 * @param {string} key - Cache key (e.g., "hanoi", "cities:all")
 * @returns {Object|null} Cached data or null if not found
 */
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
  console.log(`Cache MISS: ${key}`);
  return null;
}

/**
 * @description Write data to cache (Redis only)
 *
 * @param {string} key - Cache key
 * @param {Object} data - Data to cache
 * @param {number} customTTL - Optional custom TTL (overrides default)
 */
async function writeToCache(key, data, customTTL = null) {
  const cacheKey = key.startsWith("weather:") ? key : `cache:${key}`;
  const ttl = customTTL || getTTL(key);
  const redis = getRedisClient();

  // Write to Redis
  if (redis) {
    try {
      await redis.setex(cacheKey, ttl, JSON.stringify(data));
    } catch (redisErr) {
      console.warn(`Redis write error for ${key}:`, redisErr.message);
    }
  }
}

/**
 * @description Invalidate/delete cache for a specific key
 *
 * @param {string} key - Cache key to invalidate
 */
async function invalidateCache(key) {
  const cacheKey = key.startsWith("weather:") ? key : `cache:${key}`;
  const redis = getRedisClient();

  // Delete from Redis
  if (redis) {
    try {
      await redis.del(cacheKey);
    } catch (redisErr) {
      console.warn(`Redis delete error for ${key}:`, redisErr.message);
    }
  }
}

/**
 * @description Get data with cache-aside pattern
 * This is the main function that implements the full cache-aside pattern:
 * 1. Check cache first
 * 2. If miss, execute fetchFunction
 * 3. Write result to cache
 * 4. Return data
 *
 * @param {string} key - Cache key
 * @param {Function} fetchFunction - Async function to fetch data on cache miss
 * @returns {Object} Data from cache or fetch function
 */
async function getCachedOrFetch(key, fetchFunction) {
  // Step 1: Try to get from cache
  const cachedData = await getFromCache(key);
  if (cachedData) {
    return cachedData;
  }

  // Step 2: Cache miss - fetch from source
  const data = await fetchFunction();

  // Step 3: Write to cache (don't wait - fire and forget)
  writeToCache(key, data).catch((err) => {
    console.warn(`Background cache write failed for ${key}:`, err.message);
  });

  return data;
}

/**
 * @description Get cache metrics
 * @returns {Object} Cache hit/miss statistics
 */
function getCacheMetrics() {
  return cacheMetrics.getMetrics();
}

/**
 * @description Reset cache metrics
 */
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
