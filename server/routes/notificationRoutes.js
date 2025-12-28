const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const authMiddleware = require('../middleware/auth');

// User notification routes (authenticated users)
router.use(authMiddleware.verifyToken);

// Get user notifications
router.get('/', notificationController.getUserNotifications);
router.get('/preferences', notificationController.getPreferences);
router.post('/preferences', notificationController.updatePreferences);
router.post('/test', notificationController.sendTestNotification);
router.post('/:notificationId/read', notificationController.markAsRead);
router.post('/read-all', notificationController.markAllAsRead);
router.delete('/:notificationId', notificationController.deleteNotification);

// Admin only routes
router.use(authMiddleware.isAdmin);
router.post('/schedule-match-reminders', notificationController.scheduleMatchReminders);
router.post('/send-match-results', notificationController.sendMatchResultNotifications);
router.get('/statistics', notificationController.getStatistics);

module.exports = router;