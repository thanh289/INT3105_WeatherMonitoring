const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    // Skip health checks and skip authenticated requests (they get higher limits).
    const url = req.originalUrl || req.url;
    const path = req.path;
    if (req.user) return true; // Authenticated requests are not subject to generalLimiter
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

const alertLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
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

const guestWeatherLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    return req.user !== undefined && req.user !== null;
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests. Please wait a moment or login for higher limits.',
      retryAfter: '10 minutes'
    });
  }
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    return req.path === '/me' || req.originalUrl.includes('/me');
  },
  keyGenerator: (req, res) => {
    try {
      const email = req.body && req.body.email;
      if (email && typeof email === 'string' && email.length > 0) {
        return `auth:${email.toLowerCase()}`;
      }
    } catch (e) { }
    return ipKeyGenerator(req, res);
  },
  handler: (req, res) => {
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
