const express = require("express");
const cors = require("cors");
const compression = require("compression");
require("dotenv").config();
const {
  generalLimiter,
  authenticatedLimiter,
  alertLimiter,
} = require("./config/rateLimiter");
const { optionalAuth } = require("./middleware/auth");

const connectDB = require("./config/database");
const { initRedis } = require("./config/redis");
const weatherRoutes = require("./routes/weatherRoutes");
const cityRoutes = require("./routes/cityRoutes");
const authRoutes = require("./routes/authRoutes");
const setupCronJobs = require("./utils/cronJobs");

const app = express();

const corsOptions = {
  origin: [
    "https://weather.rohanjaiswal.in",
    "https://www.weather.rohanjaiswal.in",
    "http://localhost:5173", //  Vite default port
    "http://localhost:3000", //  Alternative React port
    "http://localhost:5174", //  Alternative Vite port
  ],
  // origin: true,
  methods: "GET,HEAD,PUT,PATCH,POST,DELETE",
  allowedHeaders: ["Content-Type", "Authorization"],
  exposedHeaders: [
    "Retry-After",
    "RateLimit-Limit",
    "RateLimit-Remaining",
    "RateLimit-Reset",
  ], // Expose rate limit headers
  credentials: true,
};

app.use(
  compression({
    level: 6,
    threshold: 1024,
    filter: (req, res) => {
      if (req.headers["x-no-compression"]) {
        return false;
      }
      return compression.filter(req, res);
    },
  })
);

app.use(cors(corsOptions));
app.use(express.json());

// Initialize database, Redis cache, and cron jobs
connectDB();
initRedis();
setupCronJobs();

// Ensure optionalAuth runs for API routes before any rate limiting
app.use("/api", optionalAuth);

// Apply alert-specific limiter to the alert endpoint
app.use("/api/setAlert", alertLimiter);

// Apply rate limiters: both guest and authenticated limiters are applied
// Each limiter skips requests that don't match its criteria
app.use("/api", generalLimiter); // For guest users (100 req/15min)
app.use("/api", authenticatedLimiter); // For authenticated users (500 req/15min)

app.use("/api/auth", authRoutes);
app.use("/api", weatherRoutes);
app.use("/api", cityRoutes);

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
