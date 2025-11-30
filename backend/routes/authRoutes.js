const express = require("express");
const router = express.Router();
const authController = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");
const { authLimiter } = require("../config/rateLimiter");

// Public routes (protected by authLimiter)
router.post("/register", authLimiter, authController.register);
router.post("/login", authLimiter, authController.login);

// Protected routes
router.get("/me", authenticate, authController.getProfile);
router.put("/profile", authenticate, authController.updateProfile);

module.exports = router;
