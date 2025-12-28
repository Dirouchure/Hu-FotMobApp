const express = require('express');
const router = express.Router();
const playerController = require('../controllers/playerController');
const authMiddleware = require('../middleware/auth');

// Public routes
router.get('/positions', playerController.getPositions);
router.get('/search', playerController.searchPlayers);

// Protected routes
router.use(authMiddleware.verifyToken);

// Player management routes
router.post('/', playerController.createPlayer);
router.get('/', playerController.getAllPlayers);
router.get('/:id', playerController.getPlayerById);
router.put('/:id', playerController.updatePlayer);
router.delete('/:id', playerController.deletePlayer);

// Player transfer (admin only)
router.post('/:id/transfer', authMiddleware.isAdmin, playerController.transferPlayer);

// Player injuries
router.post('/injuries', playerController.addInjury);

// Player statistics
router.get('/:id/stats', playerController.getPlayerStats);

module.exports = router;