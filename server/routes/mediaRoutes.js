const express = require('express');
const router = express.Router();
const mediaController = require('../controllers/mediaController');
const authMiddleware = require('../middleware/auth');

// Public routes (no authentication required)
router.get('/', mediaController.getAllMedia);
router.get('/categories', mediaController.getCategories);
router.get('/albums', mediaController.getAlbums);
router.get('/albums/:albumId', mediaController.getAlbumById);
router.get('/featured', mediaController.getFeaturedMedia);
router.get('/:mediaId', mediaController.getMediaById);
router.get('/:mediaId/comments', mediaController.getComments);
router.get('/:mediaId/file', mediaController.serveMedia);

// Authenticated routes
router.use(authMiddleware.verifyToken);

router.post('/upload', mediaController.uploadMedia);
router.put('/:mediaId', mediaController.updateMedia);
router.delete('/:mediaId', mediaController.deleteMedia);
router.post('/:mediaId/like', mediaController.toggleLike);
router.post('/:mediaId/comment', mediaController.addComment);
router.post('/albums/create', mediaController.createAlbum);

// Admin only routes
router.use(authMiddleware.isAdmin);
router.get('/statistics', mediaController.getStatistics);

module.exports = router;