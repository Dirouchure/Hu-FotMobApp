const { pool } = require('../config/database');

class Dashboard {
  // Get overall statistics
  static async getStatistics() {
    try {
      // Get counts from all tables
      const [teams] = await pool.execute('SELECT COUNT(*) as count FROM teams WHERE status = "active"');
      const [players] = await pool.execute('SELECT COUNT(*) as count FROM players WHERE is_active_player = TRUE');
      const [matches] = await pool.execute('SELECT COUNT(*) as count FROM matches');
      const [liveMatches] = await pool.execute('SELECT COUNT(*) as count FROM matches WHERE status = "ongoing"');
      const [users] = await pool.execute('SELECT COUNT(*) as count FROM users WHERE is_active = TRUE');
      const [tournaments] = await pool.execute('SELECT COUNT(*) as count FROM tournaments');
      const [venues] = await pool.execute('SELECT COUNT(*) as count FROM venues WHERE is_available = TRUE');

      // Get today's activities count
      const [todayActivities] = await pool.execute(
        'SELECT COUNT(*) as count FROM activity_logs WHERE DATE(created_at) = CURDATE()'
      );

      // Get recent matches with results
      const [recentMatches] = await pool.execute(
        `SELECT 
          m.match_id,
          m.match_date,
          m.home_score,
          m.away_score,
          ht.name as home_team,
          at.name as away_team,
          m.status
        FROM matches m
        JOIN teams ht ON m.home_team_id = ht.team_id
        JOIN teams at ON m.away_team_id = at.team_id
        WHERE m.match_date >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)
        ORDER BY m.match_date DESC
        LIMIT 10`
      );

      // Get top scorers
      const [topScorers] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          p.team_id,
          t.name as team_name,
          COUNT(CASE WHEN me.event_type = "goal" THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = "assist" THEN 1 END) as assists
        FROM players p
        LEFT JOIN match_events me ON p.player_id = me.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        WHERE me.event_type IN ('goal', 'assist')
        GROUP BY p.player_id
        ORDER BY goals DESC, assists DESC
        LIMIT 10`
      );

      // Get activity logs for dashboard
      const [activityLogs] = await pool.execute(
        `SELECT 
          al.*,
          u.username,
          u.full_name
        FROM activity_logs al
        LEFT JOIN users u ON al.user_id = u.user_id
        ORDER BY al.created_at DESC
        LIMIT 20`
      );

      // Get tournament standings
      const [standings] = await pool.execute(
        `SELECT 
          t.team_id,
          t.name as team_name,
          t.department,
          COUNT(DISTINCT m.match_id) as matches_played,
          SUM(CASE WHEN m.home_team_id = t.team_id AND m.home_score > m.away_score THEN 1 
                   WHEN m.away_team_id = t.team_id AND m.away_score > m.home_score THEN 1 ELSE 0 END) as wins,
          SUM(CASE WHEN m.home_score = m.away_score THEN 1 ELSE 0 END) as draws,
          SUM(CASE WHEN m.home_team_id = t.team_id AND m.home_score < m.away_score THEN 1 
                   WHEN m.away_team_id = t.team_id AND m.away_score < m.home_score THEN 1 ELSE 0 END) as losses,
          SUM(CASE WHEN m.home_team_id = t.team_id THEN m.home_score ELSE m.away_score END) as goals_for,
          SUM(CASE WHEN m.home_team_id = t.team_id THEN m.away_score ELSE m.home_score END) as goals_against
        FROM teams t
        LEFT JOIN matches m ON (t.team_id = m.home_team_id OR t.team_id = m.away_team_id) 
          AND m.status = 'completed'
        GROUP BY t.team_id
        ORDER BY (wins * 3 + draws) DESC, (goals_for - goals_against) DESC, goals_for DESC
        LIMIT 10`
      );

      // Calculate points for standings
      standings.forEach(team => {
        team.points = (team.wins * 3) + (team.draws * 1);
        team.goal_difference = team.goals_for - team.goals_against;
      });

      return {
        counts: {
          teams: teams[0]?.count || 0,
          players: players[0]?.count || 0,
          matches: matches[0]?.count || 0,
          liveMatches: liveMatches[0]?.count || 0,
          users: users[0]?.count || 0,
          tournaments: tournaments[0]?.count || 0,
          venues: venues[0]?.count || 0,
          todayActivities: todayActivities[0]?.count || 0
        },
        recentMatches,
        topScorers,
        activityLogs,
        standings
      };
    } catch (error) {
      console.error('Dashboard statistics error:', error);
      throw error;
    }
  }

  // Get system-wide analytics
  static async getAnalytics(timeRange = 'week') {
    let dateFilter;
    switch (timeRange) {
      case 'day':
        dateFilter = 'DATE(created_at) = CURDATE()';
        break;
      case 'week':
        dateFilter = 'created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)';
        break;
      case 'month':
        dateFilter = 'created_at >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)';
        break;
      case 'year':
        dateFilter = 'created_at >= DATE_SUB(CURDATE(), INTERVAL 365 DAY)';
        break;
      default:
        dateFilter = 'created_at >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)';
    }

    try {
      // User registration trends
      const [userTrends] = await pool.execute(
        `SELECT 
          DATE(created_at) as date,
          COUNT(*) as count
        FROM users
        WHERE ${dateFilter}
        GROUP BY DATE(created_at)
        ORDER BY date`
      );

      // Match completion trends
      const [matchTrends] = await pool.execute(
        `SELECT 
          DATE(completed_at) as date,
          COUNT(*) as count
        FROM matches
        WHERE status = 'completed' AND ${dateFilter.replace('created_at', 'completed_at')}
        GROUP BY DATE(completed_at)
        ORDER BY date`
      );

      // Activity type distribution
      const [activityDistribution] = await pool.execute(
        `SELECT 
          activity_type,
          COUNT(*) as count
        FROM activity_logs
        WHERE ${dateFilter}
        GROUP BY activity_type
        ORDER BY count DESC`
      );

      // Team performance metrics
      const [teamPerformance] = await pool.execute(
        `SELECT 
          t.name as team_name,
          COUNT(DISTINCT m.match_id) as total_matches,
          SUM(CASE WHEN (m.home_team_id = t.team_id AND m.home_score > m.away_score) 
                    OR (m.away_team_id = t.team_id AND m.away_score > m.home_score) THEN 1 ELSE 0 END) as wins,
          SUM(CASE WHEN m.home_score = m.away_score THEN 1 ELSE 0 END) as draws,
          SUM(CASE WHEN (m.home_team_id = t.team_id AND m.home_score < m.away_score) 
                    OR (m.away_team_id = t.team_id AND m.away_score < m.home_score) THEN 1 ELSE 0 END) as losses
        FROM teams t
        LEFT JOIN matches m ON (t.team_id = m.home_team_id OR t.team_id = m.away_team_id) 
          AND m.status = 'completed'
        GROUP BY t.team_id
        ORDER BY wins DESC
        LIMIT 5`
      );

      // System performance metrics
      const [systemMetrics] = await pool.execute(
        `SELECT 
          'avg_response_time' as metric,
          '150ms' as value
        UNION ALL
        SELECT 
          'server_uptime',
          '99.9%'
        UNION ALL
        SELECT 
          'active_sessions',
          CAST(COUNT(DISTINCT user_id) AS CHAR) as value
        FROM activity_logs
        WHERE created_at >= DATE_SUB(NOW(), INTERVAL 1 HOUR)`
      );

      return {
        userTrends,
        matchTrends,
        activityDistribution,
        teamPerformance,
        systemMetrics
      };
    } catch (error) {
      console.error('Analytics error:', error);
      throw error;
    }
  }

  // Log activity
  static async logActivity(userId, activityType, description, ipAddress = null, userAgent = null) {
    try {
      await pool.execute(
        `INSERT INTO activity_logs 
          (user_id, activity_type, description, ip_address, user_agent) 
         VALUES (?, ?, ?, ?, ?)`,
        [userId, activityType, description, ipAddress, userAgent]
      );
    } catch (error) {
      console.error('Activity log error:', error);
      // Don't throw error for logging failures
    }
  }

  // Get system settings
  static async getSettings(category = null) {
    try {
      let query = 'SELECT * FROM system_settings WHERE is_public = TRUE';
      const params = [];
      
      if (category) {
        query += ' AND category = ?';
        params.push(category);
      }
      
      query += ' ORDER BY category, setting_key';
      
      const [settings] = await pool.execute(query, params);
      return settings;
    } catch (error) {
      console.error('Get settings error:', error);
      throw error;
    }
  }

  // Update system setting
  static async updateSetting(settingKey, settingValue, userId) {
    try {
      const [result] = await pool.execute(
        'UPDATE system_settings SET setting_value = ?, updated_at = NOW() WHERE setting_key = ?',
        [settingValue, settingKey]
      );

      if (result.affectedRows > 0 && userId) {
        await Dashboard.logActivity(
          userId, 
          'setting_update', 
          `Updated setting: ${settingKey} = ${settingValue}`
        );
      }

      return result.affectedRows > 0;
    } catch (error) {
      console.error('Update setting error:', error);
      throw error;
    }
  }

  // Get user activity summary
  static async getUserActivitySummary(userId) {
    try {
      const [summary] = await pool.execute(
        `SELECT 
          activity_type,
          COUNT(*) as count,
          MAX(created_at) as last_activity
        FROM activity_logs
        WHERE user_id = ?
        GROUP BY activity_type
        ORDER BY count DESC`,
        [userId]
      );

      const [recentActivity] = await pool.execute(
        `SELECT 
          activity_type,
          description,
          created_at
        FROM activity_logs
        WHERE user_id = ?
        ORDER BY created_at DESC
        LIMIT 10`,
        [userId]
      );

      return {
        summary,
        recentActivity
      };
    } catch (error) {
      console.error('User activity summary error:', error);
      throw error;
    }
  }

  // Get match statistics over time
  static async getMatchStatistics(startDate, endDate) {
    try {
      const [dailyStats] = await pool.execute(
        `SELECT 
          DATE(match_date) as date,
          COUNT(*) as total_matches,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed_matches,
          SUM(CASE WHEN status = 'ongoing' THEN 1 ELSE 0 END) as live_matches,
          SUM(home_score + away_score) as total_goals,
          AVG(home_score + away_score) as avg_goals_per_match
        FROM matches
        WHERE match_date BETWEEN ? AND ?
        GROUP BY DATE(match_date)
        ORDER BY date`,
        [startDate, endDate]
      );

      const [venueStats] = await pool.execute(
        `SELECT 
          v.name as venue,
          COUNT(m.match_id) as matches_held,
          AVG(m.attendance) as avg_attendance
        FROM venues v
        LEFT JOIN matches m ON v.venue_id = m.venue_id
        WHERE m.match_date BETWEEN ? AND ?
        GROUP BY v.venue_id
        ORDER BY matches_held DESC`,
        [startDate, endDate]
      );

      return {
        dailyStats,
        venueStats
      };
    } catch (error) {
      console.error('Match statistics error:', error);
      throw error;
    }
  }

  // Get financial summary (if applicable)
  static async getFinancialSummary() {
    try {
      // This would be expanded based on your financial tracking requirements
      const [summary] = await pool.execute(
        `SELECT 
          'total_revenue' as metric,
          '0' as value,
          'ETB' as currency
        UNION ALL
        SELECT 
          'total_expenses',
          '0',
          'ETB'
        UNION ALL
        SELECT 
          'net_profit',
          '0',
          'ETB'
        UNION ALL
        SELECT 
          'pending_payments',
          '0',
          'ETB'`
      );

      return summary;
    } catch (error) {
      console.error('Financial summary error:', error);
      throw error;
    }
  }

  // Cache dashboard statistics
  static async cacheStatistics() {
    try {
      const stats = await Dashboard.getStatistics();
      const today = new Date().toISOString().split('T')[0];

      // Cache each statistic
      const statTypes = [
        ['teams_count', stats.counts.teams],
        ['players_count', stats.counts.players],
        ['matches_count', stats.counts.matches],
        ['live_matches_count', stats.counts.liveMatches],
        ['users_count', stats.counts.users],
        ['today_activities', stats.counts.todayActivities]
      ];

      for (const [statType, statValue] of statTypes) {
        await pool.execute(
          `INSERT INTO dashboard_stats (stat_date, stat_type, stat_value) 
           VALUES (?, ?, ?)
           ON DUPLICATE KEY UPDATE stat_value = VALUES(stat_value)`,
          [today, statType, statValue]
        );
      }

      return true;
    } catch (error) {
      console.error('Cache statistics error:', error);
      throw error;
    }
  }

  // Get cached statistics
  static async getCachedStatistics(days = 7) {
    try {
      const [stats] = await pool.execute(
        `SELECT 
          stat_date,
          stat_type,
          stat_value
        FROM dashboard_stats
        WHERE stat_date >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
        ORDER BY stat_date DESC, stat_type`,
        [days]
      );

      // Format data for charts
      const formattedStats = {};
      stats.forEach(stat => {
        if (!formattedStats[stat.stat_type]) {
          formattedStats[stat.stat_type] = [];
        }
        formattedStats[stat.stat_type].push({
          date: stat.stat_date,
          value: stat.stat_value
        });
      });

      return formattedStats;
    } catch (error) {
      console.error('Get cached statistics error:', error);
      throw error;
    }
  }
}

module.exports = Dashboard;