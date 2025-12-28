const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboardController');
const authMiddleware = require('../middleware/auth');

// Public routes
router.get('/health', dashboardController.healthCheck);

// Protected routes (require authentication)
router.use(authMiddleware.verifyToken);

// Dashboard statistics and analytics
router.get('/stats', dashboardController.getDashboardStats);
router.get('/analytics', dashboardController.getAnalytics);
router.get('/match-stats', dashboardController.getMatchStatistics);
router.get('/cached-stats', dashboardController.getCachedStats);

// Activity logs
router.get('/activity-logs', dashboardController.getActivityLogs);
router.get('/user-activity/:userId?', dashboardController.getUserActivity);

// System settings
router.get('/settings', dashboardController.getSystemSettings);
router.put('/settings', dashboardController.updateSystemSetting);

// Admin only routes
router.get('/financial-summary', authMiddleware.isAdmin, dashboardController.getFinancialSummary);
router.post('/clear-cache', authMiddleware.isAdmin, dashboardController.clearCache);
router.get('/export', authMiddleware.isAdmin, dashboardController.exportData);

module.exports = router;