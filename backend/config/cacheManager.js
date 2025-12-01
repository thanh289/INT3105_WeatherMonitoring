const { getRedisClient, isRedisAvailable } = require("./redis");

// Cache TTL constants (in seconds)
const CACHE_TTL = {
  WEATHER: 300, // 5 minutes - Shared data
  SUMMARY_TODAY: 600, // 10 minutes - Shared data
  SUMMARIES_HISTORY: 1800, // 30 minutes - Shared data
  CITIES_USER: 3600, // 60 minutes - User-specific
  CITIES_ACTIVE: 3600, // 60 minutes - User-specific
};

// Cache metrics tracking
const cacheMetrics = {
  hits: 0,
  misses: 0,
  sets: 0,
};

/**
 * Cache-Aside Pattern Implementation
 * 1. Check cache first
 * 2. If miss, fetch from database
 * 3. Store in cache for future requests
 * 4. Return data
 */

/**
 * Get data from cache or fetch from database
 * @param {string} key - Cache key
 * @param {Function} fetchFunction - Function to fetch data if cache misses
 * @param {number} ttl - Time to live in seconds
 * @returns {Promise<any>} Cached or fresh data
 */
const getCachedOrFetch = async (
  key,
  fetchFunction,
  ttl = CACHE_TTL.WEATHER
) => {
  const redis = getRedisClient();

  // Try to get from cache first (Cache-Aside Pattern: Step 1)
  if (isRedisAvailable()) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        cacheMetrics.hits++;
        console.log(`Cache HIT: ${key}`);
        return JSON.parse(cached);
      }
      cacheMetrics.misses++;
      console.log(`Cache MISS: ${key}`);
    } catch (error) {
      cacheMetrics.misses++;
      console.error(`Redis GET error for key ${key}:`, error.message);
      // Continue to fetch from database on cache error
    }
  } else {
    cacheMetrics.misses++;
  }

  // Cache miss or Redis unavailable - fetch from database (Cache-Aside Pattern: Step 2)
  const data = await fetchFunction();

  // Store in cache for future requests (Cache-Aside Pattern: Step 3)
  if (isRedisAvailable() && data) {
    try {
      await redis.setex(key, ttl, JSON.stringify(data));
      cacheMetrics.sets++;
      console.log(`Cached: ${key} (TTL: ${ttl}s)`);
    } catch (error) {
      console.error(`Redis SET error for key ${key}:`, error.message);
      // Continue even if cache write fails
    }
  }

  // Return data (Cache-Aside Pattern: Step 4)
  return data;
};

/**
 * Invalidate cache by key
 * @param {string} key - Cache key to invalidate
 */
const invalidateCache = async (key) => {
  const redis = getRedisClient();

  if (isRedisAvailable()) {
    try {
      await redis.del(key);
      console.log(`Cache invalidated: ${key}`);
    } catch (error) {
      console.error(`Redis DEL error for key ${key}:`, error.message);
    }
  }
};

/**
 * Invalidate multiple cache keys by pattern
 * @param {string} pattern - Pattern to match keys (e.g., "cities:user:*")
 */
const invalidateCachePattern = async (pattern) => {
  const redis = getRedisClient();

  if (isRedisAvailable()) {
    try {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
        console.log(
          `Cache invalidated: ${keys.length} keys matching "${pattern}"`
        );
      }
    } catch (error) {
      console.error(
        `Redis pattern invalidation error for ${pattern}:`,
        error.message
      );
    }
  }
};

/**
 * Set cache directly
 * @param {string} key - Cache key
 * @param {any} value - Value to cache
 * @param {number} ttl - Time to live in seconds
 */
const setCache = async (key, value, ttl = CACHE_TTL.WEATHER) => {
  const redis = getRedisClient();

  if (isRedisAvailable()) {
    try {
      await redis.setex(key, ttl, JSON.stringify(value));
      cacheMetrics.sets++;
      console.log(`Cached: ${key} (TTL: ${ttl}s)`);
    } catch (error) {
      console.error(`Redis SET error for key ${key}:`, error.message);
    }
  }
};

/**
 * Get cache directly
 * @param {string} key - Cache key
 * @returns {Promise<any|null>} Cached value or null
 */
const getCache = async (key) => {
  const redis = getRedisClient();

  if (isRedisAvailable()) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        cacheMetrics.hits++;
        console.log(`Cache HIT: ${key}`);
        return JSON.parse(cached);
      }
      cacheMetrics.misses++;
      console.log(`Cache MISS: ${key}`);
    } catch (error) {
      cacheMetrics.misses++;
      console.error(`Redis GET error for key ${key}:`, error.message);
    }
  } else {
    cacheMetrics.misses++;
  }

  return null;
};

/**
 * Get cache metrics
 * @returns {Object} Cache metrics (hits, misses, sets, hitRate)
 */
const getCacheMetrics = () => {
  const total = cacheMetrics.hits + cacheMetrics.misses;
  const hitRate = total === 0 ? 0 : (cacheMetrics.hits / total) * 100;

  return {
    hits: cacheMetrics.hits,
    misses: cacheMetrics.misses,
    sets: cacheMetrics.sets,
    totalRequests: total,
    hitRate: hitRate.toFixed(1) + '%',
  };
};

/**
 * Get actual number of keys stored in Redis
 * @returns {Promise<number>} Number of keys in Redis
 */
const getCacheSize = async () => {
  const redis = getRedisClient();

  if (!isRedisAvailable()) {
    return 0;
  }

  try {
    // Count all keys in Redis (use with caution in production with millions of keys)
    const keys = await redis.keys('*');
    return keys.length;
  } catch (error) {
    console.error('Redis DBSIZE error:', error.message);
    return 0;
  }
};

module.exports = {
  CACHE_TTL,
  getCachedOrFetch,
  invalidateCache,
  invalidateCachePattern,
  setCache,
  getCache,
  getCacheMetrics,
  getCacheSize,
};
