const Dashboard = require('../models/Dashboard');

const dashboardController = {
  // Get dashboard statistics
  getDashboardStats: async (req, res) => {
    try {
      const statistics = await Dashboard.getStatistics();
      
      res.json({
        success: true,
        statistics
      });
    } catch (error) {
      console.error('Get dashboard stats error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch dashboard statistics.'
      });
    }
  },

  // Get analytics data
  getAnalytics: async (req, res) => {
    try {
      const { timeRange } = req.query;
      const analytics = await Dashboard.getAnalytics(timeRange);
      
      res.json({
        success: true,
        analytics
      });
    } catch (error) {
      console.error('Get analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch analytics data.'
      });
    }
  },

  // Get activity logs
  getActivityLogs: async (req, res) => {
    try {
      const { limit = 50, offset = 0, userId, activityType } = req.query;
      
      const { pool } = require('../config/database');
      let query = `
        SELECT 
          al.*,
          u.username,
          u.full_name,
          u.role
        FROM activity_logs al
        LEFT JOIN users u ON al.user_id = u.user_id
        WHERE 1=1
      `;
      
      const params = [];
      
      if (userId) {
        query += ' AND al.user_id = ?';
        params.push(userId);
      }
      
      if (activityType) {
        query += ' AND al.activity_type = ?';
        params.push(activityType);
      }
      
      query += ' ORDER BY al.created_at DESC LIMIT ? OFFSET ?';
      params.push(parseInt(limit), parseInt(offset));
      
      const [logs] = await pool.execute(query, params);
      
      // Get total count
      let countQuery = 'SELECT COUNT(*) as total FROM activity_logs WHERE 1=1';
      const countParams = [];
      
      if (userId) {
        countQuery += ' AND user_id = ?';
        countParams.push(userId);
      }
      
      if (activityType) {
        countQuery += ' AND activity_type = ?';
        countParams.push(activityType);
      }
      
      const [countResult] = await pool.execute(countQuery, countParams);
      
      res.json({
        success: true,
        logs,
        total: countResult[0]?.total || 0,
        limit: parseInt(limit),
        offset: parseInt(offset)
      });
    } catch (error) {
      console.error('Get activity logs error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch activity logs.'
      });
    }
  },

  // Get system settings
  getSystemSettings: async (req, res) => {
    try {
      const { category } = req.query;
      const settings = await Dashboard.getSettings(category);
      
      res.json({
        success: true,
        settings
      });
    } catch (error) {
      console.error('Get system settings error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch system settings.'
      });
    }
  },

  // Update system setting
  updateSystemSetting: async (req, res) => {
    try {
      const { setting_key, setting_value } = req.body;
      
      if (!setting_key || setting_value === undefined) {
        return res.status(400).json({
          success: false,
          error: 'Setting key and value are required.'
        });
      }

      // Check permissions (only super admin)
      const userRole = req.user.role;
      if (userRole !== 'super_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only super administrators can update system settings.'
        });
      }

      const updated = await Dashboard.updateSetting(setting_key, setting_value, req.user.user_id);
      
      if (!updated) {
        return res.status(404).json({
          success: false,
          error: 'Setting not found.'
        });
      }

      res.json({
        success: true,
        message: 'Setting updated successfully.'
      });
    } catch (error) {
      console.error('Update system setting error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update system setting.'
      });
    }
  },

  // Get user activity summary
  getUserActivity: async (req, res) => {
    try {
      const userId = req.params.userId || req.user.user_id;
      const activitySummary = await Dashboard.getUserActivitySummary(userId);
      
      res.json({
        success: true,
        activitySummary
      });
    } catch (error) {
      console.error('Get user activity error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch user activity.'
      });
    }
  },

  // Get match statistics
  getMatchStatistics: async (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      const startDate = start_date || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const endDate = end_date || new Date().toISOString().split('T')[0];
      
      const matchStats = await Dashboard.getMatchStatistics(startDate, endDate);
      
      res.json({
        success: true,
        matchStats,
        dateRange: { startDate, endDate }
      });
    } catch (error) {
      console.error('Get match statistics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch match statistics.'
      });
    }
  },

  // Get financial summary
  getFinancialSummary: async (req, res) => {
    try {
      // Check permissions (only admin)
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can view financial summary.'
        });
      }

      const financialSummary = await Dashboard.getFinancialSummary();
      
      res.json({
        success: true,
        financialSummary
      });
    } catch (error) {
      console.error('Get financial summary error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch financial summary.'
      });
    }
  },

  // Get cached statistics
  getCachedStats: async (req, res) => {
    try {
      const { days = 7 } = req.query;
      const cachedStats = await Dashboard.getCachedStats(parseInt(days));
      
      res.json({
        success: true,
        cachedStats
      });
    } catch (error) {
      console.error('Get cached stats error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch cached statistics.'
      });
    }
  },

  // Clear cache
  clearCache: async (req, res) => {
    try {
      // Check permissions (only super admin)
      const userRole = req.user.role;
      if (userRole !== 'super_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only super administrators can clear cache.'
        });
      }

      const { pool } = require('../config/database');
      await pool.execute('DELETE FROM dashboard_stats');
      
      // Re-cache statistics
      await Dashboard.cacheStatistics();
      
      res.json({
        success: true,
        message: 'Cache cleared and rebuilt successfully.'
      });
    } catch (error) {
      console.error('Clear cache error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to clear cache.'
      });
    }
  },

  // Export data
  exportData: async (req, res) => {
    try {
      const { export_type, format = 'json' } = req.query;
      
      // Check permissions (only admin)
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can export data.'
        });
      }

      const { pool } = require('../config/database');
      let data;
      let filename;
      
      switch (export_type) {
        case 'teams':
          [data] = await pool.execute('SELECT * FROM teams ORDER BY name');
          filename = 'teams_export';
          break;
        case 'players':
          [data] = await pool.execute('SELECT * FROM players ORDER BY full_name');
          filename = 'players_export';
          break;
        case 'matches':
          [data] = await pool.execute('SELECT * FROM matches ORDER BY match_date DESC');
          filename = 'matches_export';
          break;
        case 'users':
          [data] = await pool.execute('SELECT user_id, username, email, full_name, role, department, created_at FROM users ORDER BY created_at DESC');
          filename = 'users_export';
          break;
        case 'activity_logs':
          [data] = await pool.execute('SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 1000');
          filename = 'activity_logs_export';
          break;
        default:
          return res.status(400).json({
            success: false,
            error: 'Invalid export type.'
          });
      }

      // Log the export activity
      await Dashboard.logActivity(
        req.user.user_id,
        'data_export',
        `Exported ${export_type} data in ${format} format`
      );

      if (format === 'csv') {
        // Convert to CSV
        const headers = Object.keys(data[0] || {}).join(',');
        const rows = data.map(row => Object.values(row).map(val => 
          typeof val === 'string' && val.includes(',') ? `"${val}"` : val
        ).join(','));
        const csvContent = [headers, ...rows].join('\n');
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename=${filename}_${Date.now()}.csv`);
        return res.send(csvContent);
      } else {
        // JSON format (default)
        res.json({
          success: true,
          data,
          export_type,
          exported_at: new Date().toISOString(),
          exported_by: req.user.user_id
        });
      }
    } catch (error) {
      console.error('Export data error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to export data.'
      });
    }
  },

  // System health check
  healthCheck: async (req, res) => {
    try {
      const { pool } = require('../config/database');
      
      // Check database connection
      const [dbCheck] = await pool.execute('SELECT 1 as status');
      const dbStatus = dbCheck[0]?.status === 1;
      
      // Check server time
      const serverTime = new Date().toISOString();
      
      // Get memory usage
      const memoryUsage = process.memoryUsage();
      
      // Get uptime
      const uptime = process.uptime();
      
      // Check active connections
      const [connections] = await pool.execute('SHOW STATUS LIKE "Threads_connected"');
      const activeConnections = connections[0]?.Value || 0;
      
      res.json({
        success: true,
        health: {
          database: dbStatus ? 'healthy' : 'unhealthy',
          server: 'healthy',
          timestamp: serverTime,
          uptime: `${Math.floor(uptime / 3600)}h ${Math.floor((uptime % 3600) / 60)}m ${Math.floor(uptime % 60)}s`,
          memory: {
            rss: `${Math.round(memoryUsage.rss / 1024 / 1024)}MB`,
            heapTotal: `${Math.round(memoryUsage.heapTotal / 1024 / 1024)}MB`,
            heapUsed: `${Math.round(memoryUsage.heapUsed / 1024 / 1024)}MB`
          },
          connections: {
            active: parseInt(activeConnections),
            max: 10 // From pool configuration
          }
        }
      });
    } catch (error) {
      console.error('Health check error:', error);
      res.status(500).json({
        success: false,
        error: 'Health check failed.',
        details: error.message
      });
    }
  }
};

module.exports = dashboardController;