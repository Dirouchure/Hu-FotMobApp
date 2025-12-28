const Analytics = require('../models/Analytics');
const { pool } = require('../config/database');

const analyticsController = {
  // Get overall tournament analytics
  getTournamentAnalytics: async (req, res) => {
    try {
      const { tournament_id } = req.query;
      
      const analytics = await Analytics.getTournamentAnalytics(tournament_id || null);
      
      res.json({
        success: true,
        data: analytics
      });
    } catch (error) {
      console.error('Get tournament analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch tournament analytics'
      });
    }
  },

  // Get player statistics
  getPlayerStatistics: async (req, res) => {
    try {
      const { playerId } = req.params;
      
      if (!playerId) {
        return res.status(400).json({
          success: false,
          error: 'Player ID is required'
        });
      }

      const statistics = await Analytics.getPlayerStatistics(parseInt(playerId));
      
      if (!statistics) {
        return res.status(404).json({
          success: false,
          error: 'Player not found'
        });
      }

      res.json({
        success: true,
        data: statistics
      });
    } catch (error) {
      console.error('Get player statistics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player statistics'
      });
    }
  },

  // Get team analytics
  getTeamAnalytics: async (req, res) => {
    try {
      const { teamId } = req.params;
      
      if (!teamId) {
        return res.status(400).json({
          success: false,
          error: 'Team ID is required'
        });
      }

      const analytics = await Analytics.getTeamAnalytics(parseInt(teamId));
      
      if (!analytics) {
        return res.status(404).json({
          success: false,
          error: 'Team not found'
        });
      }

      res.json({
        success: true,
        data: analytics
      });
    } catch (error) {
      console.error('Get team analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch team analytics'
      });
    }
  },

  // Get match analytics
  getMatchAnalytics: async (req, res) => {
    try {
      const { matchId } = req.params;
      
      if (!matchId) {
        return res.status(400).json({
          success: false,
          error: 'Match ID is required'
        });
      }

      const analytics = await Analytics.getMatchAnalytics(parseInt(matchId));
      
      if (!analytics) {
        return res.status(404).json({
          success: false,
          error: 'Match not found'
        });
      }

      res.json({
        success: true,
        data: analytics
      });
    } catch (error) {
      console.error('Get match analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch match analytics'
      });
    }
  },

  // Get system analytics
  getSystemAnalytics: async (req, res) => {
    try {
      const { start_date, end_date } = req.query;
      
      const startDate = start_date || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const endDate = end_date || new Date().toISOString().split('T')[0];

      const analytics = await Analytics.getSystemAnalytics(startDate, endDate);

      res.json({
        success: true,
        data: analytics,
        dateRange: { startDate, endDate }
      });
    } catch (error) {
      console.error('Get system analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch system analytics'
      });
    }
  },

  // Generate report
  generateReport: async (req, res) => {
    try {
      const { report_type, ...filters } = req.body;
      
      if (!report_type) {
        return res.status(400).json({
          success: false,
          error: 'Report type is required'
        });
      }

      const reportData = await Analytics.generateReport(report_type, filters);

      res.json({
        success: true,
        message: 'Report generated successfully',
        data: reportData
      });
    } catch (error) {
      console.error('Generate report error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to generate report'
      });
    }
  },

  // Export report as PDF/Excel
  exportReport: async (req, res) => {
    try {
      const { report_type, export_format = 'pdf', ...filters } = req.query;
      
      if (!report_type) {
        return res.status(400).json({
          success: false,
          error: 'Report type is required'
        });
      }

      const reportData = await Analytics.generateReport(report_type, filters);

      if (export_format === 'excel') {
        // Generate CSV/Excel
        let csvContent = '';
        
        switch (report_type) {
          case 'tournament_summary':
            csvContent = generateTournamentCSV(reportData.data);
            break;
          case 'player_statistics':
            csvContent = generatePlayerCSV(reportData.data);
            break;
          case 'team_performance':
            csvContent = generateTeamCSV(reportData.data);
            break;
          default:
            csvContent = 'Report Type,Generated At\n';
            csvContent += `${report_type},${new Date().toISOString()}\n`;
        }

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="${report_type}_report_${Date.now()}.csv"`);
        return res.send(csvContent);
      } else {
        // Return JSON for PDF generation on frontend
        res.json({
          success: true,
          data: reportData,
          export_format: 'json' // Frontend will convert to PDF
        });
      }
    } catch (error) {
      console.error('Export report error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to export report'
      });
    }
  },

  // Get top performers
  getTopPerformers: async (req, res) => {
    try {
      const { tournament_id, limit = 10 } = req.query;
      
      // Top scorers
      const [topScorers] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          t.name as team_name,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists,
          ps.matches_played
        FROM players p
        LEFT JOIN match_events me ON p.player_id = me.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        LEFT JOIN player_statistics ps ON p.player_id = ps.player_id
        LEFT JOIN matches m ON me.match_id = m.match_id
        WHERE me.event_type IN ('goal', 'assist')
          ${tournament_id ? 'AND m.tournament_id = ?' : ''}
        GROUP BY p.player_id
        ORDER BY goals DESC, assists DESC
        LIMIT ?`,
        tournament_id ? [tournament_id, parseInt(limit)] : [parseInt(limit)]
      );

      // Top assists
      const [topAssists] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          t.name as team_name,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals
        FROM players p
        LEFT JOIN match_events me ON p.player_id = me.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        LEFT JOIN matches m ON me.match_id = m.match_id
        WHERE me.event_type IN ('assist', 'goal')
          ${tournament_id ? 'AND m.tournament_id = ?' : ''}
        GROUP BY p.player_id
        ORDER BY assists DESC, goals DESC
        LIMIT ?`,
        tournament_id ? [tournament_id, parseInt(limit)] : [parseInt(limit)]
      );

      // Clean sheets (goalkeepers)
      const [cleanSheets] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          t.name as team_name,
          ps.clean_sheets,
          ps.matches_played,
          ps.goals_conceded
        FROM players p
        LEFT JOIN player_statistics ps ON p.player_id = ps.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        WHERE p.position LIKE '%keeper%' OR p.position LIKE '%goalie%'
        ORDER BY ps.clean_sheets DESC, ps.goals_conceded ASC
        LIMIT ?`,
        [parseInt(limit)]
      );

      // Most disciplined players (fewest cards)
      const [mostDisciplined] = await pool.execute(
        `SELECT 
          p.player_id,
          p.full_name,
          t.name as team_name,
          ps.matches_played,
          ps.yellow_cards,
          ps.red_cards,
          (ps.yellow_cards * 1 + ps.red_cards * 3) as discipline_score
        FROM players p
        LEFT JOIN player_statistics ps ON p.player_id = ps.player_id
        LEFT JOIN teams t ON p.team_id = t.team_id
        WHERE ps.matches_played > 0
        ORDER BY discipline_score ASC, ps.matches_played DESC
        LIMIT ?`,
        [parseInt(limit)]
      );

      res.json({
        success: true,
        data: {
          topScorers,
          topAssists,
          cleanSheets,
          mostDisciplined
        }
      });
    } catch (error) {
      console.error('Get top performers error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch top performers'
      });
    }
  },

  // Get performance trends
  getPerformanceTrends: async (req, res) => {
    try {
      const { period = 'month', team_id, player_id } = req.query;
      
      let dateCondition = '';
      switch (period) {
        case 'week':
          dateCondition = 'AND match_date >= DATE_SUB(NOW(), INTERVAL 7 DAY)';
          break;
        case 'month':
          dateCondition = 'AND match_date >= DATE_SUB(NOW(), INTERVAL 30 DAY)';
          break;
        case 'quarter':
          dateCondition = 'AND match_date >= DATE_SUB(NOW(), INTERVAL 90 DAY)';
          break;
        case 'year':
          dateCondition = 'AND match_date >= DATE_SUB(NOW(), INTERVAL 365 DAY)';
          break;
      }

      // Goals trend
      const [goalsTrend] = await pool.execute(
        `SELECT 
          DATE(m.match_date) as date,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals
        FROM matches m
        LEFT JOIN match_events me ON m.match_id = me.match_id
        WHERE m.status = 'completed'
          ${dateCondition}
          ${team_id ? 'AND (m.home_team_id = ? OR m.away_team_id = ?)' : ''}
          ${player_id ? 'AND me.player_id = ?' : ''}
        GROUP BY DATE(m.match_date)
        ORDER BY date`,
        team_id ? [team_id, team_id] : player_id ? [player_id] : []
      );

      // Matches trend
      const [matchesTrend] = await pool.execute(
        `SELECT 
          DATE(match_date) as date,
          COUNT(*) as matches,
          SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
          SUM(home_score + away_score) as total_goals
        FROM matches
        WHERE 1=1
          ${dateCondition}
          ${team_id ? 'AND (home_team_id = ? OR away_team_id = ?)' : ''}
        GROUP BY DATE(match_date)
        ORDER BY date`,
        team_id ? [team_id, team_id] : []
      );

      // Player performance trend
      const [playerTrend] = player_id ? await pool.execute(
        `SELECT 
          DATE(m.match_date) as date,
          COUNT(CASE WHEN me.event_type = 'goal' THEN 1 END) as goals,
          COUNT(CASE WHEN me.event_type = 'assist' THEN 1 END) as assists,
          COUNT(CASE WHEN me.event_type = 'yellow_card' THEN 1 END) as yellow_cards
        FROM matches m
        LEFT JOIN match_events me ON m.match_id = me.match_id
        WHERE m.status = 'completed'
          AND me.player_id = ?
          ${dateCondition}
        GROUP BY DATE(m.match_date)
        ORDER BY date`,
        [player_id]
      ) : { data: [] };

      res.json({
        success: true,
        data: {
          goalsTrend,
          matchesTrend,
          playerTrend: playerTrend.data || playerTrend
        },
        period
      });
    } catch (error) {
      console.error('Get performance trends error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch performance trends'
      });
    }
  },

  // Update cached analytics
  updateCachedAnalytics: async (req, res) => {
    try {
      const { date } = req.body;
      
      await Analytics.updateCachedAnalytics(date);

      res.json({
        success: true,
        message: 'Cached analytics updated successfully'
      });
    } catch (error) {
      console.error('Update cached analytics error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update cached analytics'
      });
    }
  }
};

// Helper functions for CSV generation
function generateTournamentCSV(data) {
  let csv = 'Tournament Analytics Report\n\n';
  csv += 'Overall Statistics\n';
  csv += 'Metric,Value\n';
  
  if (data.overall) {
    Object.entries(data.overall).forEach(([key, value]) => {
      csv += `${key},${value || 0}\n`;
    });
  }
  
  csv += '\nTop Scorers\n';
  csv += 'Rank,Player,Team,Goals,Assists\n';
  
  if (data.topScorers && data.topScorers.length > 0) {
    data.topScorers.forEach((player, index) => {
      csv += `${index + 1},${player.full_name},${player.team_name},${player.goals || 0},${player.assists || 0}\n`;
    });
  }
  
  return csv;
}

function generatePlayerCSV(data) {
  let csv = 'Player Statistics Report\n\n';
  
  if (data.player) {
    csv += `Player: ${data.player.full_name}\n`;
    csv += `Team: ${data.player.team_name}\n`;
    csv += `Position: ${data.player.position}\n\n`;
    
    csv += 'Statistics\n';
    csv += 'Metric,Value\n';
    csv += `Matches Played,${data.player.matches_played || 0}\n`;
    csv += `Goals,${data.player.goals || 0}\n`;
    csv += `Assists,${data.player.assists || 0}\n`;
    csv += `Yellow Cards,${data.player.yellow_cards || 0}\n`;
    csv += `Red Cards,${data.player.red_cards || 0}\n`;
  }
  
  return csv;
}

function generateTeamCSV(data) {
  let csv = 'Team Performance Report\n\n';
  
  if (data.team) {
    csv += `Team: ${data.team.name}\n`;
    csv += `Department: ${data.team.department}\n\n`;
    
    csv += 'Performance Statistics\n';
    csv += 'Metric,Value\n';
    csv += `Matches Played,${data.team.matches_played || 0}\n`;
    csv += `Wins,${data.team.wins || 0}\n`;
    csv += `Draws,${data.team.draws || 0}\n`;
    csv += `Losses,${data.team.losses || 0}\n`;
    csv += `Goals For,${data.team.goals_for || 0}\n`;
    csv += `Goals Against,${data.team.goals_against || 0}\n`;
    csv += `Goal Difference,${(data.team.goals_for || 0) - (data.team.goals_against || 0)}\n`;
  }
  
  return csv;
}

module.exports = analyticsController;