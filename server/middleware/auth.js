const jwt = require('jsonwebtoken');
const { pool } = require('../config/database');

const authMiddleware = {
  // Verify JWT token
  verifyToken: (req, res, next) => {
    const token = req.headers.authorization?.split(' ')[1];
    
    if (!token) {
      return res.status(401).json({ 
        success: false, 
        error: 'Access denied. No token provided.' 
      });
    }

    try {
      const verified = jwt.verify(token, process.env.JWT_SECRET);
      req.user = verified;
      next();
    } catch (error) {
      return res.status(401).json({ 
        success: false, 
        error: 'Invalid or expired token.' 
      });
    }
  },

  // Check if user is admin
  isAdmin: (req, res, next) => {
    if (req.user.role !== 'super_admin' && req.user.role !== 'tournament_admin') {
      return res.status(403).json({ 
        success: false, 
        error: 'Access denied. Admin privileges required.' 
      });
    }
    next();
  },

  // Check if user is team manager or admin
  isTeamManagerOrAdmin: async (req, res, next) => {
    const { role, user_id } = req.user;
    
    // Admins can access everything
    if (role === 'super_admin' || role === 'tournament_admin') {
      return next();
    }

    // Team managers can only access their team's data
    if (role === 'team_manager') {
      const teamId = req.params.teamId || req.body.team_id;
      
      if (!teamId) {
        return res.status(400).json({ 
          success: false, 
          error: 'Team ID required for team manager access.' 
        });
      }

      try {
        const [teams] = await pool.execute(
          'SELECT team_id FROM teams WHERE created_by = ? AND team_id = ?',
          [user_id, teamId]
        );

        if (teams.length === 0) {
          return res.status(403).json({ 
            success: false, 
            error: 'Access denied. You can only manage your own team.' 
          });
        }
      } catch (error) {
        return res.status(500).json({ 
          success: false, 
          error: 'Server error while checking permissions.' 
        });
      }
    }

    next();
  }
};

module.exports = authMiddleware;