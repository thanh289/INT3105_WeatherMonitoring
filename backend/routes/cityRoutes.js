const express = require("express");
const router = express.Router();
const cityController = require("../controllers/cityController");
const { authenticate } = require("../middleware/auth");

// All city routes require authentication
router.get("/cities", authenticate, cityController.getAllCities);
router.get("/cities/active", authenticate, cityController.getActiveCities);
router.post("/cities", authenticate, cityController.addCity);
router.post("/cities/validate", authenticate, cityController.validateCity);
router.post(
  "/cities/initialize",
  authenticate,
  cityController.initializeDefaultCities
);
router.put("/cities/:id", authenticate, cityController.updateCity);
router.delete("/cities/:id", authenticate, cityController.deleteCity);

module.exports = router;
