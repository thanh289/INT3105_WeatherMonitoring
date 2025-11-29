const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');

// General API limiter: 100 requests per 15 minutes per IP
// This protects against both guest and authenticated user abuse
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Reduced from 200 to 100 for better protection
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: true, // Return `X-RateLimit-*` headers
  skip: (req) => {
    // Skip health checks - check multiple patterns to ensure it works
    const url = req.originalUrl || req.url;
    const path = req.path;
    return url.includes('/health') || path.includes('/health') ||
      url === '/api/health' || path === '/health';
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: '15 minutes'
    });
  }
});// Alert-specific limiter: 10 requests per hour per IP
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

// Guest-specific limiter for weather endpoints: 50 requests per 10 minutes per IP
// Stricter than general limiter to prevent guest abuse
const guestWeatherLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 50, // 50 requests per 10 minutes
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    // Skip for authenticated users - only apply to guests
    return req.user !== undefined && req.user !== null;
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment or login for higher limits.',
      retryAfter: '10 minutes'
    });
  }
});

// Auth-specific limiter: stricter limits to protect login/register endpoints.
// Uses email (if provided) as the key so that multiple users behind the same IP
// won't all get blocked when one account is under attack. Falls back to IP.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 15, // Increased from 8 to 15 attempts per window
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    // Skip rate limiting for profile endpoint to avoid blocking after rate limit recovery
    return req.path === '/me' || req.originalUrl.includes('/me');
  },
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
  guestWeatherLimiter,
};
