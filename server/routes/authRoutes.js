const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const authMiddleware = require('../middleware/auth');

// Public routes
router.post('/register', authController.register);
router.post('/login', authController.login);

// Protected routes
router.get('/profile', authMiddleware.verifyToken, authController.getProfile);
router.post('/logout', authMiddleware.verifyToken, authController.logout);
router.post('/change-password', authMiddleware.verifyToken, authController.changePassword);

// Admin only routes
router.get('/users', authMiddleware.verifyToken, authMiddleware.isAdmin, async (req, res) => {
  // Get all users (admin only)
  const { pool } = require('../config/database');
  
  try {
    const [users] = await pool.execute(
      'SELECT user_id, username, email, full_name, role, department, is_active, last_login FROM users ORDER BY created_at DESC'
    );
    
    res.json({
      success: true,
      users
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: 'Failed to fetch users.'
    });
  }
});

module.exports = router;