const { pool } = require('../config/database');

class Analytics {
  // Get overall tournament analytics
  static async getTournamentAnalytics(tournamentId = null) {
    try {
      let query = `
        SELECT 
          COUNT(DISTINCT m.match_id) as total_matches,
          SUM(CASE WHEN m.status = 'completed' THEN 1 ELSE 0 END) as completed_matches,
          SUM(m.home_score + m.away_score) as total_goals,
          AVG(m.home_score + m.away_score) as avg_goals_per_match,
          SUM(m.attendance) as total_attendance,
          AVG(m.attendance) as avg_attendance,
          COUNT(DISTINCT t.team_id) as total_teams,
          COUNT(DISTINCT p.player_id) as total_players
        FROM matches m
        LEFT JOIN teams ht ON m.home_team_id = ht.team_id
        LEFT JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN teams t ON t.team_id IN (m.home_team_id, m.away_team_id)
        LEFT JOIN players p ON p.team_id = t.team_id
        WHERE m.status = 'completed'
      `;
      
      const params = [];
      
      if (tournamentId) {
        query += ' AND m.tournament_id = ?';
        params.push(tournamentId);
      }
      
      const [overallStats] = await pool.execute(query, params);
      
      // Get top scorers
      const [topScorers] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          t.name as team_name,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists
        FROM players p
        LEFT JOIN match_events me ON p.player_id = me.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        LEFT JOIN matches m ON me.match_id = m.match_id
        WHERE me.event_type IN ('goal', 'assist') 
          AND m.status = 'completed'
          ${tournamentId ? 'AND m.tournament_id = ?' : ''}
        GROUP BY p.player_id
        ORDER BY goals DESC, assists DESC
        LIMIT 10`,
        tournamentId ? [tournamentId] : []
      );
      
      // Get match statistics over time
      const [matchTrends] = await pool.execute(
        `SELECT 
          DATE(m.match_date) as date,
          COUNT(*) as matches_count,
          AVG(m.home_score + m.away_score) as avg_goals,
          SUM(m.attendance) as total_attendance
        FROM matches m
        WHERE m.status = 'completed'
          ${tournamentId ? 'AND m.tournament_id = ?' : ''}
        GROUP BY DATE(m.match_date)
        ORDER BY date`,
        tournamentId ? [tournamentId] : []
      );
      
      // Get team performance
      const [teamPerformance] = await pool.execute(
        `SELECT 
          t.team_id,
          t.name as team_name,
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
          ${tournamentId ? 'AND m.tournament_id = ?' : ''}
        GROUP BY t.team_id
        ORDER BY (wins * 3 + draws) DESC`,
        tournamentId ? [tournamentId] : []
      );
      
      return {
        overall: overallStats[0] || {},
        topScorers,
        matchTrends,
        teamPerformance
      };
    } catch (error) {
      console.error('Get tournament analytics error:', error);
      throw error;
    }
  }

  // Get player detailed statistics
  static async getPlayerStatistics(playerId) {
    try {
      const [playerStats] = await pool.execute(
        `SELECT 
          p.*,
          t.name as team_name,
          t.department,
          ps.matches_played,
          ps.goals,
          ps.assists,
          ps.yellow_cards,
          ps.red_cards,
          ps.minutes_played,
          ps.shots,
          ps.shots_on_target,
          ps.passes,
          ps.pass_accuracy,
          ps.tackles,
          ps.interceptions,
          ps.clearances,
          ps.saves,
          ps.clean_sheets,
          ps.goals_conceded,
          ps.rating
        FROM players p
        LEFT JOIN player_statistics ps ON p.player_id = ps.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        WHERE p.player_id = ?`,
        [playerId]
      );
      
      if (playerStats.length === 0) {
        return null;
      }
      
      // Get match-by-match performance
      const [matchPerformance] = await pool.execute(
        `SELECT 
          m.match_id,
          m.match_date,
          ht.name as home_team,
          at.name as away_team,
          m.home_score,
          m.away_score,
          CASE 
            WHEN p.team_id = m.home_team_id THEN m.home_score
            ELSE m.away_score
          END as team_score,
          CASE 
            WHEN p.team_id = m.away_team_id THEN m.home_score
            ELSE m.away_score
          END as opponent_score,
          GROUP_CONCAT(DISTINCT 
            CASE 
              WHEN me.event_type = 'goal' THEN CONCAT('⚽ Goal (', me.minute, 'min)')
              WHEN me.event_type = 'assist' THEN CONCAT('🎯 Assist (', me.minute, 'min)')
              WHEN me.event_type = 'yellow_card' THEN CONCAT('🟨 Yellow Card (', me.minute, 'min)')
              WHEN me.event_type = 'red_card' THEN CONCAT('🟥 Red Card (', me.minute, 'min)')
            END
          ) as events
        FROM matches m
        JOIN teams ht ON m.home_team_id = ht.team_id
        JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN match_events me ON m.match_id = me.match_id AND me.player_id = ?
        LEFT JOIN players p ON p.player_id = ?
        WHERE (m.home_team_id = p.team_id OR m.away_team_id = p.team_id)
          AND m.status = 'completed'
        GROUP BY m.match_id
        ORDER BY m.match_date DESC`,
        [playerId, playerId]
      );
      
      // Get performance by position
      const [positionStats] = await pool.execute(
        `SELECT 
          p.position,
          COUNT(DISTINCT m.match_id) as matches_played,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists
        FROM players p
        LEFT JOIN match_events me ON p.player_id = me.player_id
        LEFT JOIN matches m ON me.match_id = m.match_id
        WHERE p.player_id = ?
          AND m.status = 'completed'
        GROUP BY p.position`,
        [playerId]
      );
      
      return {
        player: playerStats[0],
        matchPerformance,
        positionStats
      };
    } catch (error) {
      console.error('Get player statistics error:', error);
      throw error;
    }
  }

  // Get team detailed analytics
  static async getTeamAnalytics(teamId) {
    try {
      const [teamStats] = await pool.execute(
        `SELECT 
          t.*,
          ts.matches_played,
          ts.wins,
          ts.draws,
          ts.losses,
          ts.goals_for,
          ts.goals_against,
          ts.clean_sheets,
          ts.yellow_cards,
          ts.red_cards,
          ts.shots,
          ts.shots_on_target,
          ts.possession_avg,
          ts.corners,
          ts.fouls,
          ts.offsides
        FROM teams t
        LEFT JOIN team_statistics ts ON t.team_id = ts.team_id
        WHERE t.team_id = ?`,
        [teamId]
      );
      
      if (teamStats.length === 0) {
        return null;
      }
      
      // Get home vs away performance
      const [homeAwayStats] = await pool.execute(
        `SELECT 
          CASE 
            WHEN home_team_id = ? THEN 'home'
            ELSE 'away'
          END as venue,
          COUNT(*) as matches_played,
          SUM(CASE 
            WHEN (home_team_id = ? AND home_score > away_score) 
              OR (away_team_id = ? AND away_score > home_score) THEN 1 
            ELSE 0 
          END) as wins,
          SUM(CASE WHEN home_score = away_score THEN 1 ELSE 0 END) as draws,
          SUM(CASE 
            WHEN (home_team_id = ? AND home_score < away_score) 
              OR (away_team_id = ? AND away_score < home_score) THEN 1 
            ELSE 0 
          END) as losses,
          SUM(CASE WHEN home_team_id = ? THEN home_score ELSE away_score END) as goals_for,
          SUM(CASE WHEN home_team_id = ? THEN away_score ELSE home_score END) as goals_against
        FROM matches
        WHERE (home_team_id = ? OR away_team_id = ?)
          AND status = 'completed'
        GROUP BY venue`,
        [teamId, teamId, teamId, teamId, teamId, teamId, teamId, teamId, teamId]
      );
      
      // Get player contributions
      const [playerContributions] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          p.position,
          p.jersey_number,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists,
          COUNT(CASE WHEN me.event_type = 'yellow_card' THEN 1 END) as yellow_cards,
          COUNT(CASE WHEN me.event_type = 'red_card' THEN 1 END) as red_cards
        FROM players p
        LEFT JOIN match_events me ON p.player_id = me.player_id
        LEFT JOIN matches m ON me.match_id = m.match_id
        WHERE p.team_id = ?
          AND m.status = 'completed'
        GROUP BY p.player_id
        ORDER BY goals DESC, assists DESC`,
        [teamId]
      );
      
      // Get match history
      const [matchHistory] = await pool.execute(
        `SELECT 
          m.match_id,
          m.match_date,
          ht.name as home_team,
          at.name as away_team,
          m.home_score,
          m.away_score,
          m.round,
          v.name as venue,
          CASE 
            WHEN ? = m.home_team_id AND m.home_score > m.away_score THEN 'win'
            WHEN ? = m.away_team_id AND m.away_score > m.home_score THEN 'win'
            WHEN m.home_score = m.away_score THEN 'draw'
            ELSE 'loss'
          END as result
        FROM matches m
        JOIN teams ht ON m.home_team_id = ht.team_id
        JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN venues v ON m.venue_id = v.venue_id
        WHERE (m.home_team_id = ? OR m.away_team_id = ?)
          AND m.status = 'completed'
        ORDER BY m.match_date DESC
        LIMIT 10`,
        [teamId, teamId, teamId, teamId]
      );
      
      return {
        team: teamStats[0],
        homeAwayStats,
        playerContributions,
        matchHistory
      };
    } catch (error) {
      console.error('Get team analytics error:', error);
      throw error;
    }
  }

  // Generate match analytics report
  static async getMatchAnalytics(matchId) {
    try {
      const [matchData] = await pool.execute(
        `SELECT 
          m.*,
          ht.name as home_team_name,
          ht.team_color as home_team_color,
          at.name as away_team_name,
          at.team_color as away_team_color,
          v.name as venue_name,
          v.location,
          ma.*
        FROM matches m
        JOIN teams ht ON m.home_team_id = ht.team_id
        JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN venues v ON m.venue_id = v.venue_id
        LEFT JOIN match_analytics ma ON m.match_id = ma.match_id
        WHERE m.match_id = ?`,
        [matchId]
      );
      
      if (matchData.length === 0) {
        return null;
      }
      
      // Get match events timeline
      const [timeline] = await pool.execute(
        `SELECT 
          me.*,
          p.full_name as player_name,
          p.jersey_number,
          t.name as team_name,
          sp.full_name as secondary_player_name
        FROM match_events me
        LEFT JOIN players p ON me.player_id = p.player_id
        LEFT JOIN players sp ON me.secondary_player_id = sp.player_id
        LEFT JOIN teams t ON me.team_id = t.team_id
        WHERE me.match_id = ?
        ORDER BY me.minute ASC, me.extra_minute ASC`,
        [matchId]
      );
      
      // Get player ratings
      const [playerRatings] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          p.position,
          p.jersey_number,
          t.name as team_name,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists,
          COUNT(CASE WHEN me.event_type = 'yellow_card' THEN 1 END) as yellow_cards,
          COUNT(CASE WHEN me.event_type = 'red_card' THEN 1 END) as red_cards
        FROM players p
        LEFT JOIN teams t ON p.team_id = t.team_id
        LEFT JOIN match_events me ON p.player_id = me.player_id AND me.match_id = ?
        WHERE p.team_id IN (SELECT home_team_id FROM matches WHERE match_id = ? 
                           UNION 
                           SELECT away_team_id FROM matches WHERE match_id = ?)
        GROUP BY p.player_id
        ORDER BY t.team_id, p.position`,
        [matchId, matchId, matchId]
      );
      
      return {
        match: matchData[0],
        timeline,
        playerRatings
      };
    } catch (error) {
      console.error('Get match analytics error:', error);
      throw error;
    }
  }

  // Get system usage analytics
  static async getSystemAnalytics(startDate, endDate) {
    try {
      // User activity
      const [userActivity] = await pool.execute(
        `SELECT 
          DATE(created_at) as date,
          COUNT(*) as new_users,
          SUM(CASE WHEN role = 'player' THEN 1 ELSE 0 END) as players,
          SUM(CASE WHEN role = 'coach' THEN 1 ELSE 0 END) as coaches,
          SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admins
        FROM users
        WHERE created_at BETWEEN ? AND ?
        GROUP BY DATE(created_at)
        ORDER BY date`,
        [startDate, endDate]
      );
      
      // Match activity
      const [matchActivity] = await pool.execute(
        `SELECT 
          DATE(match_date) as date,
          COUNT(*) as matches_scheduled,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as matches_completed,
          SUM(CASE WHEN status = 'ongoing' THEN 1 ELSE 0 END) as matches_live,
          SUM(home_score + away_score) as total_goals
        FROM matches
        WHERE match_date BETWEEN ? AND ?
        GROUP BY DATE(match_date)
        ORDER BY date`,
        [startDate, endDate]
      );
      
      // System logs
      const [systemLogs] = await pool.execute(
        `SELECT 
          activity_type,
          COUNT(*) as count
        FROM activity_logs
        WHERE created_at BETWEEN ? AND ?
        GROUP BY activity_type
        ORDER BY count DESC
        LIMIT 10`,
        [startDate, endDate]
      );
      
      // Popular pages
      const [popularPages] = await pool.execute(
        `SELECT 
          'teams' as page,
          COUNT(*) as visits
        FROM activity_logs
        WHERE activity_type LIKE '%team%' AND created_at BETWEEN ? AND ?
        UNION
        SELECT 
          'matches' as page,
          COUNT(*) as visits
        FROM activity_logs
        WHERE activity_type LIKE '%match%' AND created_at BETWEEN ? AND ?
        UNION
        SELECT 
          'players' as page,
          COUNT(*) as visits
        FROM activity_logs
        WHERE activity_type LIKE '%player%' AND created_at BETWEEN ? AND ?
        ORDER BY visits DESC`,
        [startDate, endDate, startDate, endDate, startDate, endDate]
      );
      
      return {
        userActivity,
        matchActivity,
        systemLogs,
        popularPages
      };
    } catch (error) {
      console.error('Get system analytics error:', error);
      throw error;
    }
  }

  // Update cached analytics
  static async updateCachedAnalytics(date = null) {
    try {
      const analyticsDate = date || new Date().toISOString().split('T')[0];
      
      // Get today's analytics
      const tournamentAnalytics = await Analytics.getTournamentAnalytics();
      
      // Cache in analytics_summary table
      await pool.execute(
        `INSERT INTO analytics_summary (summary_date, summary_type, data)
         VALUES (?, 'tournament_overview', ?)
         ON DUPLICATE KEY UPDATE data = VALUES(data), updated_at = NOW()`,
        [analyticsDate, JSON.stringify(tournamentAnalytics)]
      );
      
      return true;
    } catch (error) {
      console.error('Update cached analytics error:', error);
      throw error;
    }
  }

  // Generate report data
  static async generateReport(reportType, filters = {}) {
    try {
      let reportData = {};
      
      switch (reportType) {
        case 'tournament_summary':
          reportData = await Analytics.getTournamentAnalytics(filters.tournamentId);
          break;
          
        case 'team_performance':
          if (filters.teamId) {
            reportData = await Analytics.getTeamAnalytics(filters.teamId);
          }
          break;
          
        case 'player_statistics':
          if (filters.playerId) {
            reportData = await Analytics.getPlayerStatistics(filters.playerId);
          }
          break;
          
        case 'match_report':
          if (filters.matchId) {
            reportData = await Analytics.getMatchAnalytics(filters.matchId);
          }
          break;
          
        case 'system_usage':
          reportData = await Analytics.getSystemAnalytics(
            filters.startDate || '2024-01-01',
            filters.endDate || new Date().toISOString().split('T')[0]
          );
          break;
      }
      
      return {
        reportType,
        generatedAt: new Date().toISOString(),
        filters,
        data: reportData
      };
    } catch (error) {
      console.error('Generate report error:', error);
      throw error;
    }
  }
}

module.exports = Analytics;