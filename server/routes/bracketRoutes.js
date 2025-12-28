const express = require("express");
const router = express.Router();
const bracketController = require("../controllers/bracketController");
const authMiddleware = require("../middleware/auth");

// Public routes
router.get("/types", bracketController.getBracketTypes);
router.get("/:bracketId/details", bracketController.getBracketDetails);
router.get(
  "/:bracketId/visualization",
  bracketController.getBracketVisualization
);
router.get(
  "/tournament/:tournamentId",
  bracketController.getTournamentBrackets
);

// Protected routes (require authentication)
router.use(authMiddleware.verifyToken);

// Admin only routes
router.post(
  "/generate",
  authMiddleware.isAdmin,
  bracketController.generateBracket
);
router.post(
  "/:bracketMatchId/update-result",
  authMiddleware.isAdmin,
  bracketController.updateMatchResult
);
router.delete(
  "/:bracketId",
  authMiddleware.isAdmin,
  bracketController.deleteBracket
);

module.exports = router;
