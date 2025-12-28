const { pool } = require('../config/database');

const liveMatchController = {
  // Get live match details with events
  getLiveMatchDetails: async (req, res) => {
    try {
      const matchId = req.params.id;

      const [matches] = await pool.execute(
        `SELECT 
          m.*,
          ht.name as home_team_name,
          ht.team_color as home_team_color,
          at.name as away_team_name,
          at.team_color as away_team_color,
          v.name as venue_name
        FROM matches m
        LEFT JOIN teams ht ON m.home_team_id = ht.team_id
        LEFT JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN venues v ON m.venue_id = v.venue_id
        WHERE m.match_id = ?`,
        [matchId]
      );

      if (matches.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'Match not found.'
        });
      }

      const match = matches[0];

      // Get match events
      const [events] = await pool.execute(
        `SELECT 
          me.*,
          p.full_name as player_name,
          p.player_number,
          t.name as team_name,
          t.team_color
        FROM match_events me
        JOIN players p ON me.player_id = p.player_id
        JOIN teams t ON me.team_id = t.team_id
        WHERE me.match_id = ?
        ORDER BY me.minute ASC`,
        [matchId]
      );

      // Get match statistics
      const [stats] = await pool.execute(
        `SELECT 
          COUNT(CASE WHEN event_type = 'goal' AND team_id = ? THEN 1 END) as home_goals,
          COUNT(CASE WHEN event_type = 'goal' AND team_id = ? THEN 1 END) as away_goals,
          COUNT(CASE WHEN event_type = 'yellow_card' AND team_id = ? THEN 1 END) as home_yellow_cards,
          COUNT(CASE WHEN event_type = 'yellow_card' AND team_id = ? THEN 1 END) as away_yellow_cards,
          COUNT(CASE WHEN event_type = 'red_card' AND team_id = ? THEN 1 END) as home_red_cards,
          COUNT(CASE WHEN event_type = 'red_card' AND team_id = ? THEN 1 END) as away_red_cards,
          COUNT(CASE WHEN event_type = 'substitution' AND team_id = ? THEN 1 END) as home_subs,
          COUNT(CASE WHEN event_type = 'substitution' AND team_id = ? THEN 1 END) as away_subs
        FROM match_events
        WHERE match_id = ?`,
        [match.home_team_id, match.away_team_id, match.home_team_id, match.away_team_id, 
         match.home_team_id, match.away_team_id, match.home_team_id, match.away_team_id, matchId]
      );

      // Get current minute (mock for now - in production you'd calculate from start time)
      const currentMinute = match.status === 'ongoing' ? 65 : null;

      res.json({
        success: true,
        match: {
          ...match,
          events,
          statistics: stats[0] || {},
          currentMinute
        }
      });

    } catch (error) {
      console.error('Get live match error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch live match details.'
      });
    }
  },

  // Add match event (goal, card, substitution)
  addMatchEvent: async (req, res) => {
    try {
      const { match_id, player_id, team_id, event_type, minute, description, is_home_team } = req.body;

      // Validate required fields
      if (!match_id || !player_id || !team_id || !event_type || minute === undefined) {
        return res.status(400).json({
          success: false,
          error: 'Match ID, player ID, team ID, event type, and minute are required.'
        });
      }

      // Check permissions
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can add match events.'
        });
      }

      // Insert event
      const [result] = await pool.execute(
        `INSERT INTO match_events 
          (match_id, player_id, team_id, event_type, minute, description, is_home_team) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [match_id, player_id, team_id, event_type, minute, description, is_home_team]
      );

      // Update match score if it's a goal
      if (event_type === 'goal') {
        const [match] = await pool.execute(
          'SELECT home_team_id, home_score, away_score FROM matches WHERE match_id = ?',
          [match_id]
        );

        if (match.length > 0) {
          if (is_home_team) {
            await pool.execute(
              'UPDATE matches SET home_score = home_score + 1 WHERE match_id = ?',
              [match_id]
            );
          } else {
            await pool.execute(
              'UPDATE matches SET away_score = away_score + 1 WHERE match_id = ?',
              [match_id]
            );
          }
        }
      }

      // Update player statistics
      if (event_type === 'goal') {
        await pool.execute(
          'UPDATE players SET goals = goals + 1 WHERE player_id = ?',
          [player_id]
        );
      } else if (event_type === 'yellow_card') {
        await pool.execute(
          'UPDATE players SET yellow_cards = yellow_cards + 1 WHERE player_id = ?',
          [player_id]
        );
      } else if (event_type === 'red_card') {
        await pool.execute(
          'UPDATE players SET red_cards = red_cards + 1 WHERE player_id = ?',
          [player_id]
        );
      }

      res.status(201).json({
        success: true,
        message: 'Match event added successfully.',
        eventId: result.insertId
      });

    } catch (error) {
      console.error('Add match event error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to add match event.'
      });
    }
  },

  // Update match score directly
  updateLiveScore: async (req, res) => {
    try {
      const { home_score, away_score } = req.body;
      const matchId = req.params.id;

      if (home_score === undefined || away_score === undefined) {
        return res.status(400).json({
          success: false,
          error: 'Both home score and away score are required.'
        });
      }

      // Check permissions
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can update live scores.'
        });
      }

      await pool.execute(
        'UPDATE matches SET home_score = ?, away_score = ? WHERE match_id = ?',
        [home_score, away_score, matchId]
      );

      res.json({
        success: true,
        message: 'Live score updated successfully.'
      });

    } catch (error) {
      console.error('Update live score error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to update live score.'
      });
    }
  },

  // Start match (set status to ongoing)
  startLiveMatch: async (req, res) => {
    try {
      const matchId = req.params.id;

      // Check permissions
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can start matches.'
        });
      }

      await pool.execute(
        'UPDATE matches SET status = "ongoing", completed_at = NULL WHERE match_id = ?',
        [matchId]
      );

      res.json({
        success: true,
        message: 'Match started successfully.'
      });

    } catch (error) {
      console.error('Start live match error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to start match.'
      });
    }
  },

  // End match (set status to completed)
  endLiveMatch: async (req, res) => {
    try {
      const matchId = req.params.id;

      // Check permissions
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can end matches.'
        });
      }

      await pool.execute(
        'UPDATE matches SET status = "completed", completed_at = NOW() WHERE match_id = ?',
        [matchId]
      );

      res.json({
        success: true,
        message: 'Match ended successfully.'
      });

    } catch (error) {
      console.error('End live match error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to end match.'
      });
    }
  },

  // Get live matches (ongoing)
  getLiveMatches: async (req, res) => {
    try {
      const [matches] = await pool.execute(
        `SELECT 
          m.*,
          ht.name as home_team_name,
          ht.team_color as home_team_color,
          at.name as away_team_name,
          at.team_color as away_team_color,
          v.name as venue_name,
          COUNT(me.event_id) as total_events
        FROM matches m
        LEFT JOIN teams ht ON m.home_team_id = ht.team_id
        LEFT JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN venues v ON m.venue_id = v.venue_id
        LEFT JOIN match_events me ON m.match_id = me.match_id
        WHERE m.status = 'ongoing'
        GROUP BY m.match_id
        ORDER BY m.match_date, m.match_time`
      );

      res.json({
        success: true,
        matches
      });

    } catch (error) {
      console.error('Get live matches error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch live matches.'
      });
    }
  },

  // Get match timeline (events ordered by time)
  getMatchTimeline: async (req, res) => {
    try {
      const matchId = req.params.id;

      const [events] = await pool.execute(
        `SELECT 
          me.*,
          p.full_name as player_name,
          p.player_number,
          t.name as team_name,
          t.team_color,
          CASE 
            WHEN me.event_type = 'goal' THEN '⚽ Goal'
            WHEN me.event_type = 'yellow_card' THEN '🟨 Yellow Card'
            WHEN me.event_type = 'red_card' THEN '🟥 Red Card'
            WHEN me.event_type = 'substitution' THEN '🔄 Substitution'
            WHEN me.event_type = 'penalty' THEN '🎯 Penalty'
            ELSE me.event_type
          END as event_label
        FROM match_events me
        JOIN players p ON me.player_id = p.player_id
        JOIN teams t ON me.team_id = t.team_id
        WHERE me.match_id = ?
        ORDER BY me.minute ASC`,
        [matchId]
      );

      res.json({
        success: true,
        events
      });

    } catch (error) {
      console.error('Get match timeline error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch match timeline.'
      });
    }
  }
};

module.exports = liveMatchController;