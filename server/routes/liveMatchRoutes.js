const express = require('express');
const router = express.Router();
const liveMatchController = require('../controllers/liveMatchController');
const authMiddleware = require('../middleware/auth');

// Public routes
router.get('/live', liveMatchController.getAllLiveMatches);
router.get('/:matchId/details', liveMatchController.getLiveMatchDetails);
router.get('/:matchId/timeline', liveMatchController.getMatchTimeline);

// Protected routes (require authentication)
router.use(authMiddleware.verifyToken);

// Admin only routes
router.post('/start', authMiddleware.isAdmin, liveMatchController.startLiveMatch);
router.post('/end', authMiddleware.isAdmin, liveMatchController.endLiveMatch);
router.post('/events', authMiddleware.isAdmin, liveMatchController.addMatchEvent);
router.post('/commentary', authMiddleware.isAdmin, liveMatchController.addCommentary);
router.post('/status', authMiddleware.isAdmin, liveMatchController.updateMatchStatus);
router.post('/statistics', authMiddleware.isAdmin, liveMatchController.updateStatistics);

module.exports = router;