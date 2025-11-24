const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { generalLimiter, alertLimiter } = require('./config/rateLimiter');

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


connectDB();
setupCronJobs();

// Apply alert-specific limiter to the alert endpoint
app.use('/api/setAlert', alertLimiter);

// Apply general limiter to all other API endpoints (health is skipped inside the limiter)
app.use('/api', generalLimiter);

app.use('/api', weatherRoutes);

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
