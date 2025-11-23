const express = require('express');
const cors = require('cors');
require('dotenv').config();
const rateLimit = require('express-rate-limit');

const connectDB = require('./config/database');
const weatherRoutes = require('./routes/weatherRoutes');
const setupCronJobs = require('./utils/cronJobs');

const app = express();

const corsOptions = {
  origin: [
    "https://weather.rohanjaiswal.in",
    "https://www.weather.rohanjaiswal.in",
    "http://localhost:5173",  //  Vite default port
    "http://localhost:3000",  //  Alternative React port
    "http://localhost:5174",  //  Alternative Vite port
  ],
  // origin: true,
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  allowedHeaders: ["Content-Type", "Authorization"], // Add 'Authorization' here
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json());

// Rate limiting
const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100,
  standardHeaders: true,
  legacyHeaders: true,
  skip: (req) => {
    // Skip health checks from monitoring and skip setAlert so it can use a stricter limiter
    return req.originalUrl === '/api/health' || req.path === '/health' || req.originalUrl === '/api/setAlert' || req.path === '/setAlert';
  },
  handler: (req, res) => {
    res.status(429).json({
      error: 'Too many requests from this IP, please try again later.',
      retryAfter: '15 minutes'
    });
  },
});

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
  },
});

connectDB();
setupCronJobs();

// Apply alert-specific limiter to the alert endpoint
app.use('/api/setAlert', alertLimiter);

// Apply general limiter to all other API endpoints (health is skipped)
app.use('/api', generalLimiter);

app.use('/api', weatherRoutes);

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
