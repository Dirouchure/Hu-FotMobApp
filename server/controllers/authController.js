const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');

const authController = {
  // Register new user
  register: async (req, res) => {
    const { username, password, email, full_name, role, department } = req.body;

    try {
      // Validate input
      if (!username || !password || !full_name || !email) {
        return res.status(400).json({
          success: false,
          error: 'Please provide all required fields.'
        });
      }

      // Check if user already exists
      const [existingUsers] = await pool.execute(
        'SELECT user_id FROM users WHERE username = ? OR email = ?',
        [username, email]
      );

      if (existingUsers.length > 0) {
        return res.status(400).json({
          success: false,
          error: 'Username or email already exists.'
        });
      }

      // Hash password
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      // Insert new user
      const [result] = await pool.execute(
        `INSERT INTO users (username, password_hash, email, full_name, role, department) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [username, passwordHash, email, full_name, role || 'viewer', department || null]
      );

      // Generate JWT token
      const token = jwt.sign(
        {
          user_id: result.insertId,
          username,
          role: role || 'viewer',
          full_name
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRE || '7d' }
      );

      res.status(201).json({
        success: true,
        message: 'User registered successfully.',
        token,
        user: {
          user_id: result.insertId,
          username,
          email,
          full_name,
          role: role || 'viewer',
          department: department || null
        }
      });

    } catch (error) {
      console.error('Registration error:', error);
      res.status(500).json({
        success: false,
        error: 'Server error during registration.'
      });
    }
  },

  // Login user
  login: async (req, res) => {
    const { username, password } = req.body;

    try {
      // Find user
      const [users] = await pool.execute(
        'SELECT * FROM users WHERE username = ? AND is_active = 1',
        [username]
      );

      if (users.length === 0) {
        return res.status(401).json({
          success: false,
          error: 'Invalid username or password.'
        });
      }

      const user = users[0];

      // Check password
      const validPassword = await bcrypt.compare(password, user.password_hash);
      if (!validPassword) {
        return res.status(401).json({
          success: false,
          error: 'Invalid username or password.'
        });
      }

      // Update last login
      await pool.execute(
        'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE user_id = ?',
        [user.user_id]
      );

      // Generate JWT token
      const token = jwt.sign(
        {
          user_id: user.user_id,
          username: user.username,
          role: user.role,
          full_name: user.full_name
        },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRE || '7d' }
      );

      // Create session record
      await pool.execute(
        `INSERT INTO user_sessions (session_id, user_id, ip_address, user_agent, expires_at) 
         VALUES (?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 7 DAY))`,
        [token, user.user_id, req.ip, req.headers['user-agent']]
      );

      res.json({
        success: true,
        message: 'Login successful.',
        token,
        user: {
          user_id: user.user_id,
          username: user.username,
          email: user.email,
          full_name: user.full_name,
          role: user.role,
          department: user.department,
          last_login: user.last_login
        }
      });

    } catch (error) {
      console.error('Login error:', error);
      res.status(500).json({
        success: false,
        error: 'Server error during login.'
      });
    }
  },

  // Get user profile
  getProfile: async (req, res) => {
    try {
      const [users] = await pool.execute(
        'SELECT user_id, username, email, full_name, role, department, last_login FROM users WHERE user_id = ?',
        [req.user.user_id]
      );

      if (users.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'User not found.'
        });
      }

      res.json({
        success: true,
        user: users[0]
      });

    } catch (error) {
      console.error('Profile error:', error);
      res.status(500).json({
        success: false,
        error: 'Server error fetching profile.'
      });
    }
  },

  // Logout
  logout: async (req, res) => {
    const token = req.headers.authorization?.split(' ')[1];
    
    try {
      if (token) {
        await pool.execute(
          'DELETE FROM user_sessions WHERE session_id = ?',
          [token]
        );
      }

      res.json({
        success: true,
        message: 'Logged out successfully.'
      });

    } catch (error) {
      console.error('Logout error:', error);
      res.status(500).json({
        success: false,
        error: 'Server error during logout.'
      });
    }
  },

  // Change password
  changePassword: async (req, res) => {
    const { currentPassword, newPassword } = req.body;

    try {
      // Get current user with password
      const [users] = await pool.execute(
        'SELECT password_hash FROM users WHERE user_id = ?',
        [req.user.user_id]
      );

      if (users.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'User not found.'
        });
      }

      // Verify current password
      const validPassword = await bcrypt.compare(currentPassword, users[0].password_hash);
      if (!validPassword) {
        return res.status(401).json({
          success: false,
          error: 'Current password is incorrect.'
        });
      }

      // Hash new password
      const salt = await bcrypt.genSalt(10);
      const newPasswordHash = await bcrypt.hash(newPassword, salt);

      // Update password
      await pool.execute(
        'UPDATE users SET password_hash = ? WHERE user_id = ?',
        [newPasswordHash, req.user.user_id]
      );

      // Invalidate all existing sessions
      await pool.execute(
        'DELETE FROM user_sessions WHERE user_id = ?',
        [req.user.user_id]
      );

      res.json({
        success: true,
        message: 'Password changed successfully. Please login again.'
      });

    } catch (error) {
      console.error('Change password error:', error);
      res.status(500).json({
        success: false,
        error: 'Server error changing password.'
      });
    }
  }
};

module.exports = authController;