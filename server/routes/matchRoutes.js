const express = require("express");
const router = express.Router();
const matchController = require("../controllers/matchController");
const authMiddleware = require("../middleware/auth");

// Public routes
router.get("/upcoming", matchController.getUpcomingMatches);
router.get("/live", matchController.getLiveMatches);
router.get("/today", matchController.getTodayMatches);
router.get("/availability", matchController.checkVenueAvailability);

// Protected routes
router.use(authMiddleware.verifyToken);

// Match management routes
router.post("/", matchController.createMatch);
router.get("/", matchController.getAllMatches);
router.get("/:id", matchController.getMatchById);
router.put("/:id", matchController.updateMatch);
router.delete("/:id", matchController.deleteMatch);

// Match operations
router.post("/:id/reschedule", matchController.rescheduleMatch);
router.post("/:id/start", matchController.startMatch);
router.post("/:id/complete", matchController.completeMatch);
router.patch("/:id/score", matchController.updateScore);

// Match officials
router.post("/:id/officials", matchController.addOfficial);

// Match lineups
router.post("/:id/lineup", matchController.addToLineup);

// Fixture generation (admin only)
router.post(
  "/generate-fixtures",
  authMiddleware.isAdmin,
  matchController.generateFixtures
);

module.exports = router;
