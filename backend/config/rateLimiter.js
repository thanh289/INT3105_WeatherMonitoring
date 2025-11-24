const rateLimit = require('express-rate-limit');

// General API limiter: 100 requests per 15 minutes per IP
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: true, // Return `X-RateLimit-*` headers
  skip: (req) => {
    // Skip health checks (mounted under /api/health)
    return req.originalUrl === '/api/health' || req.path === '/health';
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: '15 minutes'
    });
  }
});

// Alert-specific limiter: 10 requests per hour per IP
const alertLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  standardHeaders: true,
  legacyHeaders: true,
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: '1 hour'
    });
  }
});

module.exports = {
  generalLimiter,
  alertLimiter,
};
