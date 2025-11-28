const express = require("express");
const router = express.Router();
const {
  forceOpen,
  forceClose,
  getBreakerByName,
} = require("../config/circuitBreaker");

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

module.exports = router;
