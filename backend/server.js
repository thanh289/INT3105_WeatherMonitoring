const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/database");
const { initRedis } = require("./config/redis");
const weatherRoutes = require("./routes/weatherRoutes");
const cityRoutes = require("./routes/cityRoutes");
const adminRoutes = require("./routes/adminRoutes");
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
  allowedHeaders: ["Content-Type", "Authorization"], // Add 'Authorization' here
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json());

// Initialize database and cache
connectDB();
initRedis();
setupCronJobs();

app.use("/api", weatherRoutes);
app.use("/api", cityRoutes);
app.use("/admin", adminRoutes);

const port = process.env.PORT || 3001;
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});
