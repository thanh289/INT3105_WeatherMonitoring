const express = require("express");
const router = express.Router();
const {
  forceOpen,
  forceClose,
  getBreakerByName,
} = require("../config/circuitBreaker");
const cacheMetrics = require("../utils/cacheMetrics");
const { getRedisClient } = require("../config/redis");

// NOTE: For dev/testing we expose these endpoints without auth.
// In production you should protect these routes.

router.post("/breaker/:name/open", (req, res) => {
  const name = req.params.name;
  const ok = forceOpen(name);
  res.json({ name, action: "open", ok });
});

router.post("/breaker/:name/close", (req, res) => {
  const name = req.params.name;
  const ok = forceClose(name);
  res.json({ name, action: "close", ok });
});

router.get("/breaker/:name", (req, res) => {
  const name = req.params.name;
  const b = getBreakerByName(name);
  if (!b) return res.status(404).json({ error: "not found" });
  return res.json({
    name,
    opened: !!b.opened,
    halfOpen: !!b.halfOpen,
    stats: b.stats,
  });
});

// --- Redis Cache inspection endpoints (dev only) ---
// GET /admin/cache/stats -> summary: total keys in Redis
router.get("/cache/stats", async (req, res) => {
  try {
    const redis = getRedisClient();
    if (!redis) {
      return res.status(503).json({ error: "Redis not available" });
    }

    const keys = await redis.keys("*");
    const total = keys.length;

    res.json({ total, keys: keys.slice(0, 20) }); // Show first 20 keys
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /admin/cache/metrics -> returns hits/misses/totalRequests/hitRate from Redis
router.get("/cache/metrics", async (req, res) => {
  try {
    const redis = getRedisClient();
    const mem = cacheMetrics.getMetrics();

    let cacheSize = 0;
    let keys = [];

    if (redis) {
      const allKeys = await redis.keys("*");
      cacheSize = allKeys.length;
      keys = allKeys.slice(0, 20); // First 20 keys
    }

    res.json({
      hits: mem.hits,
      misses: mem.misses,
      totalRequests: mem.totalRequests,
      hitRate: mem.hitRate,
      cacheSize,
      keys,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /admin/cache/:key -> get cache value for specific key
router.get("/cache/:key", async (req, res) => {
  try {
    const redis = getRedisClient();
    if (!redis) {
      return res.status(503).json({ error: "Redis not available" });
    }

    const key = req.params.key;
    const cacheKey = key.startsWith("weather:") ? key : `cache:${key}`;

    const value = await redis.get(cacheKey);
    if (!value) {
      return res.status(404).json({ error: "Key not found in cache" });
    }

    const ttl = await redis.ttl(cacheKey);

    return res.json({
      key: cacheKey,
      ttl: ttl > 0 ? ttl : "expired",
      data: JSON.parse(value),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
