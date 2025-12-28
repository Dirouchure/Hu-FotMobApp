const express = require("express");
const router = express.Router();
const Venue = require("../models/Venue");
const authMiddleware = require("../middleware/auth");

// Public routes
router.get("/", async (req, res) => {
  try {
    const venues = await Venue.findAll();
    res.json({
      success: true,
      venues,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to fetch venues",
    });
  }
});

router.get("/:id", async (req, res) => {
  try {
    const venue = await Venue.findById(req.params.id);

    if (!venue) {
      return res.status(404).json({
        success: false,
        error: "Venue not found",
      });
    }

    res.json({
      success: true,
      venue,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to fetch venue",
    });
  }
});

// Protected routes
router.use(authMiddleware.verifyToken);
router.use(authMiddleware.isAdmin);

router.post("/", async (req, res) => {
  try {
    const { name, location, capacity, surface_type } = req.body;

    if (!name || !location) {
      return res.status(400).json({
        success: false,
        error: "Name and location are required",
      });
    }

    const venueId = await Venue.create(req.body);

    res.status(201).json({
      success: true,
      message: "Venue created successfully",
      venueId,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to create venue",
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const updated = await Venue.update(req.params.id, req.body);

    if (!updated) {
      return res.status(404).json({
        success: false,
        error: "Venue not found",
      });
    }

    res.json({
      success: true,
      message: "Venue updated successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to update venue",
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const deleted = await Venue.delete(req.params.id);

    if (!deleted) {
      return res.status(404).json({
        success: false,
        error: "Venue not found",
      });
    }

    res.json({
      success: true,
      message: "Venue deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: "Failed to delete venue",
    });
  }
});

module.exports = router;
