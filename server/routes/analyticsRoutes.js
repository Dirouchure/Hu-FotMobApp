const express = require("express");
const router = express.Router();
const analyticsController = require("../controllers/analyticsController");
const authMiddleware = require("../middleware/auth");

// Public routes (some analytics are public)
router.get("/tournament", analyticsController.getTournamentAnalytics);
router.get("/top-performers", analyticsController.getTopPerformers);
router.get("/performance-trends", analyticsController.getPerformanceTrends);
router.get("/player/:playerId", analyticsController.getPlayerStatistics);
router.get("/team/:teamId", analyticsController.getTeamAnalytics);
router.get("/match/:matchId", analyticsController.getMatchAnalytics);

// Protected routes
router.use(authMiddleware.verifyToken);

// Admin only routes
router.get(
  "/system",
  authMiddleware.isAdmin,
  analyticsController.getSystemAnalytics
);
router.post(
  "/generate-report",
  authMiddleware.isAdmin,
  analyticsController.generateReport
);
router.get(
  "/export-report",
  authMiddleware.isAdmin,
  analyticsController.exportReport
);
router.post(
  "/update-cache",
  authMiddleware.isAdmin,
  analyticsController.updateCachedAnalytics
);

module.exports = router;
