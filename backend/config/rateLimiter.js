const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');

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

// Auth-specific limiter: stricter limits to protect login/register endpoints.
// Uses email (if provided) as the key so that multiple users behind the same IP
// won't all get blocked when one account is under attack. Falls back to IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 8, // e.g. 8 attempts per window
  standardHeaders: true,
  legacyHeaders: true,
  keyGenerator: (req, res) => {
    try {
      const email = req.body && req.body.email;
      if (email && typeof email === 'string' && email.length > 0) {
        return `auth:${email.toLowerCase()}`;
      }
    } catch (e) {
      // ignore and fallback to IP
    }
    // Use the library helper to generate an IP-based key (handles IPv6 correctly)
    return ipKeyGenerator(req, res);
  },
  handler: (req, res) => {
    // Inform clients how long to wait (seconds)
    const retrySeconds = Math.ceil(15 * 60);
    res.set('Retry-After', String(retrySeconds));
    res.status(429).json({
      error: 'TOO_MANY_REQUESTS',
      message: 'Too many authentication attempts. Please try again later.',
      retryAfter: `${retrySeconds} seconds`
    });
  }
});

module.exports = {
  generalLimiter,
  alertLimiter,
  authLimiter,
};
