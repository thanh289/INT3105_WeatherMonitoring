const express = require("express");
const router = express.Router();
const cityController = require("../controllers/cityController");

router.get("/cities", cityController.getAllCities);
router.get("/cities/active", cityController.getActiveCities);
router.post("/cities", cityController.addCity);
router.post("/cities/validate", cityController.validateCity);
router.post("/cities/initialize", cityController.initializeDefaultCities);
router.put("/cities/:id", cityController.updateCity);
router.delete("/cities/:id", cityController.deleteCity);

module.exports = router;
