const express = require("express");
const router = express.Router();
const {
  forceOpen,
  forceClose,
  getBreakerByName,
} = require("../config/circuitBreaker");
const WeatherCache = require("../models/WeatherCache");
const cacheMetrics = require("../utils/cacheMetrics");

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

// --- Cache inspection endpoints (dev only) ---
// GET /admin/cache/stats -> summary: total count
router.get("/cache/stats", async (req, res) => {
  try {
    const total = await WeatherCache.countDocuments();
    // Return only the total count here; other details (keys etc.) are available
    // from /admin/cache and /admin/cache/metrics.
    res.json({ total });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /admin/cache -> list (paginated)
router.get("/cache", async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit || "50", 10), 200);
    const page = Math.max(parseInt(req.query.page || "1", 10), 1);
    const skip = (page - 1) * limit;
    const docs = await WeatherCache.find()
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();
    res.json({
      page,
      limit,
      count: docs.length,
      data: docs.map((d) => ({
        city: d.city,
        updatedAt: d.updatedAt,
        expiresAt: d.expiresAt,
      })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});
// GET /admin/cache/metrics -> returns hits/misses/totalRequests/hitRate/cacheSize/keys
router.get("/cache/metrics", async (req, res) => {
  try {
    const mem = cacheMetrics.getMetrics();
    const cacheSize = await WeatherCache.countDocuments();
    // return up to 20 most-recently-updated city keys
    const recentDocs = await WeatherCache.find()
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();
    const keys = recentDocs.map((d) => d.city);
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

// GET /admin/cache/:city -> get cache for specific city
router.get("/cache/:city", async (req, res) => {
  try {
    const cityParam = req.params.city;
    const doc = await WeatherCache.findOne({ city: cityParam }).lean();
    if (!doc) return res.status(404).json({ error: "not found" });
    return res.json({
      city: doc.city,
      updatedAt: doc.updatedAt,
      expiresAt: doc.expiresAt,
      data: doc.data,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
