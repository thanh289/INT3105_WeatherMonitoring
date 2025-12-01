const { getRedisClient, isRedisAvailable } = require("./redis");

// Cache TTL constants (in seconds)
const CACHE_TTL = {
  WEATHER: 300,
  SUMMARY_TODAY: 600,
  SUMMARIES_HISTORY: 1800,
  CITIES_USER: 3600,
  CITIES_ACTIVE: 3600,
};

const cacheMetrics = {
  hits: 0,
  misses: 0,
  sets: 0,
};

const getCachedOrFetch = async (
  key,
  fetchFunction,
  ttl = CACHE_TTL.WEATHER
) => {
  const redis = getRedisClient();

  if (isRedisAvailable()) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        cacheMetrics.hits++;
        return JSON.parse(cached);
      }
      cacheMetrics.misses++;
    } catch (error) {
      cacheMetrics.misses++;
      console.error(`Redis GET error: ${error.message}`);
    }
  } else {
    cacheMetrics.misses++;
  }

  const data = await fetchFunction();

  if (isRedisAvailable() && data) {
    try {
      await redis.setex(key, ttl, JSON.stringify(data));
      cacheMetrics.sets++;
    } catch (error) {
      console.error(`Redis SET error: ${error.message}`);
    }
  }

  return data;
};

const invalidateCache = async (key) => {
  const redis = getRedisClient();
  if (isRedisAvailable()) {
    try {
      await redis.del(key);
    } catch (error) {
      console.error(`Redis DEL error: ${error.message}`);
    }
  }
};

const invalidateCachePattern = async (pattern) => {
  const redis = getRedisClient();
  if (isRedisAvailable()) {
    try {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } catch (error) {
      console.error(`Redis invalidation error: ${error.message}`);
    }
  }
};

const setCache = async (key, value, ttl = CACHE_TTL.WEATHER) => {
  const redis = getRedisClient();
  if (isRedisAvailable()) {
    try {
      await redis.setex(key, ttl, JSON.stringify(value));
      cacheMetrics.sets++;
    } catch (error) {
      console.error(`Redis SET error: ${error.message}`);
    }
  }
};

const getCache = async (key) => {
  const redis = getRedisClient();
  if (isRedisAvailable()) {
    try {
      const cached = await redis.get(key);
      if (cached) {
        cacheMetrics.hits++;
        return JSON.parse(cached);
      }
      cacheMetrics.misses++;
    } catch (error) {
      cacheMetrics.misses++;
      console.error(`Redis GET error: ${error.message}`);
    }
  } else {
    cacheMetrics.misses++;
  }
  return null;
};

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

const getCacheSize = async () => {
  const redis = getRedisClient();
  if (!isRedisAvailable()) return 0;

  try {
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