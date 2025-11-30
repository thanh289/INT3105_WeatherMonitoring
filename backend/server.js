const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/database");
const { initRedis } = require("./config/redis");
const weatherRoutes = require("./routes/weatherRoutes");
const cityRoutes = require("./routes/cityRoutes");
const adminRoutes = require("./routes/adminRoutes");
const compression = require("compression");
require("dotenv").config();
const { generalLimiter, alertLimiter } = require("./config/rateLimiter");
const { optionalAuth } = require("./middleware/auth");

const connectDB = require("./config/database");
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

// Initialize database and cache
connectDB();
initRedis();
setupCronJobs();

app.use("/api", weatherRoutes);
app.use("/api", cityRoutes);
app.use("/admin", adminRoutes);
// Ensure optionalAuth runs for API routes before any general rate limiting
app.use("/api", optionalAuth);

// Apply alert-specific limiter to the alert endpoint
app.use("/api/setAlert", alertLimiter);

// Apply general limiter to all other API endpoints (health is skipped inside the limiter
// and authenticated requests are skipped by the limiter's `skip` rule)
app.use("/api", generalLimiter);

app.use("/api/auth", authRoutes);
app.use("/api", weatherRoutes);
app.use("/api", cityRoutes);

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
