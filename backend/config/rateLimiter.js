const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');

// General API limiter: 200 requests per 15 minutes per IP
// Authenticated users will be allowed up to this amount (higher than guests)
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200, // increased to provide stronger incentive for authentication
  standardHeaders: true, // Return rate limit info in the `RateLimit-*` headers
  legacyHeaders: true, // Return `X-RateLimit-*` headers
  skip: (req) => {
    // Skip health checks and authenticated users (they have separate limiter)
    const url = req.originalUrl || req.url;
    const path = req.path;
    if (req.user) return true; // Skip - use authenticatedLimiter instead
    return url.includes('/health') || path.includes('/health') ||
      url === '/api/health' || path === '/health';
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: '15 minutes'
    });
  }
});

// Authenticated users limiter: 500 requests per 15 minutes (5x more than guests)
const authenticatedLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // Authenticated users get higher limit
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    // Only apply to authenticated users
    const url = req.originalUrl || req.url;
    const path = req.path;
    // Skip health checks and non-authenticated requests
    if (!req.user) return true; // Skip - use generalLimiter instead
    return url.includes('/health') || path.includes('/health') ||
      url === '/api/health' || path === '/health';
  },
  keyGenerator: (req, res) => {
    // Use userId as key for authenticated users
    if (req.user && req.user._id) {
      return `auth:${req.user._id}`;
    }
    return ipKeyGenerator(req, res);
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment before trying again.',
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

// Guest-specific limiter for weather endpoints: 20 requests per 10 minutes per IP
// Much stricter than authenticated limits to encourage registration
const guestWeatherLimiter = rateLimit({
  windowMs: 10 * 60 * 1000, // 10 minutes
  max: 20, // 20 requests per 10 minutes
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
  authenticatedLimiter,
  alertLimiter,
  authLimiter,
  guestWeatherLimiter,
};
