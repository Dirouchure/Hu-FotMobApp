const Player = require('../models/Player');

const playerController = {
  // Create new player (REQ-2)
  createPlayer: async (req, res) => {
    try {
      // Validate required fields
      const { team_id, full_name, player_number, position } = req.body;
      
      if (!team_id || !full_name || !player_number || !position) {
        return res.status(400).json({
          success: false,
          error: 'Team ID, full name, player number, and position are required.'
        });
      }

      // Check if user has permission to add player to this team
      const userRole = req.user.role;
      const userId = req.user.user_id;
      
      if (userRole === 'team_manager') {
        const { pool } = require('../config/database');
        const [teams] = await pool.execute(
          'SELECT team_id FROM teams WHERE created_by = ? AND team_id = ?',
          [userId, team_id]
        );

        if (teams.length === 0) {
          return res.status(403).json({
            success: false,
            error: 'You can only add players to your own team.'
          });
        }
      }

      const playerId = await Player.create({
        ...req.body,
        created_by: userId
      });

      res.status(201).json({
        success: true,
        message: 'Player created successfully.',
        playerId
      });

    } catch (error) {
      console.error('Create player error:', error);
      res.status(400).json({
        success: false,
        error: error.message || 'Failed to create player.'
      });
    }
  },

  // Get all players (with optional filters)
  getAllPlayers: async (req, res) => {
    try {
      const filters = {
        team_id: req.query.team_id,
        position: req.query.position,
        status: req.query.status,
        search: req.query.search
      };

      const players = await Player.findAll(filters);

      res.json({
        success: true,
        count: players.length,
        players
      });

    } catch (error) {
      console.error('Get players error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch players.'
      });
    }
  },

  // Get single player with details
  getPlayerById: async (req, res) => {
    try {
      const player = await Player.findById(req.params.id);

      if (!player) {
        return res.status(404).json({
          success: false,
          error: 'Player not found.'
        });
      }

      // Get player statistics
      const stats = await Player.getStats(req.params.id);

      res.json({
        success: true,
        player: {
          ...player,
          stats
        }
      });

    } catch (error) {
      console.error('Get player error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player details.'
      });
    }
  },

  // Update player
  updatePlayer: async (req, res) => {
    try {
      // Check permissions
      const userRole = req.user.role;
      const userId = req.user.user_id;
      const playerId = req.params.id;

      if (userRole === 'team_manager') {
        const { pool } = require('../config/database');
        const [playerTeams] = await pool.execute(
          `SELECT t.team_id 
           FROM players p 
           JOIN teams t ON p.team_id = t.team_id 
           WHERE p.player_id = ? AND t.created_by = ?`,
          [playerId, userId]
        );

        if (playerTeams.length === 0) {
          return res.status(403).json({
            success: false,
            error: 'You can only update players in your own team.'
          });
        }
      }

      const updated = await Player.update(playerId, req.body);

      if (!updated) {
        return res.status(404).json({
          success: false,
          error: 'Player not found or no changes made.'
        });
      }

      res.json({
        success: true,
        message: 'Player updated successfully.'
      });

    } catch (error) {
      console.error('Update player error:', error);
      res.status(400).json({
        success: false,
        error: error.message || 'Failed to update player.'
      });
    }
  },

  // Delete player (soft delete)
  deletePlayer: async (req, res) => {
    try {
      // Check permissions
      const userRole = req.user.role;
      const userId = req.user.user_id;
      const playerId = req.params.id;

      if (userRole === 'team_manager') {
        const { pool } = require('../config/database');
        const [playerTeams] = await pool.execute(
          `SELECT t.team_id 
           FROM players p 
           JOIN teams t ON p.team_id = t.team_id 
           WHERE p.player_id = ? AND t.created_by = ?`,
          [playerId, userId]
        );

        if (playerTeams.length === 0) {
          return res.status(403).json({
            success: false,
            error: 'You can only delete players from your own team.'
          });
        }
      }

      const deleted = await Player.delete(playerId);

      if (!deleted) {
        return res.status(404).json({
          success: false,
          error: 'Player not found.'
        });
      }

      res.json({
        success: true,
        message: 'Player deleted successfully.'
      });

    } catch (error) {
      console.error('Delete player error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete player.'
      });
    }
  },

  // Transfer player to another team
  transferPlayer: async (req, res) => {
    try {
      const { to_team_id, transfer_type, reason } = req.body;
      const playerId = req.params.id;

      if (!to_team_id) {
        return res.status(400).json({
          success: false,
          error: 'Destination team ID is required.'
        });
      }

      // Only admins can transfer players
      const userRole = req.user.role;
      if (userRole !== 'super_admin' && userRole !== 'tournament_admin') {
        return res.status(403).json({
          success: false,
          error: 'Only administrators can transfer players.'
        });
      }

      await Player.transfer(playerId, to_team_id, {
        transfer_type,
        reason,
        created_by: req.user.user_id
      });

      res.json({
        success: true,
        message: 'Player transferred successfully.'
      });

    } catch (error) {
      console.error('Transfer player error:', error);
      res.status(400).json({
        success: false,
        error: error.message || 'Failed to transfer player.'
      });
    }
  },

  // Get player positions
  getPositions: async (req, res) => {
    try {
      const positions = await Player.getPositions();
      
      res.json({
        success: true,
        positions
      });

    } catch (error) {
      console.error('Get positions error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player positions.'
      });
    }
  },

  // Search players
  searchPlayers: async (req, res) => {
    try {
      const { q } = req.query;

      if (!q || q.length < 2) {
        return res.json({
          success: true,
          players: []
        });
      }

      const players = await Player.search(q);

      res.json({
        success: true,
        players
      });

    } catch (error) {
      console.error('Search players error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to search players.'
      });
    }
  },

  // Add injury record
  addInjury: async (req, res) => {
    try {
      const { pool } = require('../config/database');
      const { player_id, injury_type, description, date_injured, expected_recovery_date, severity } = req.body;

      if (!player_id || !injury_type || !date_injured) {
        return res.status(400).json({
          success: false,
          error: 'Player ID, injury type, and date injured are required.'
        });
      }

      const [result] = await pool.execute(
        `INSERT INTO player_injuries (
          player_id, injury_type, description, date_injured, 
          expected_recovery_date, severity, status
        ) VALUES (?, ?, ?, ?, ?, ?, 'recovering')`,
        [player_id, injury_type, description, date_injured, expected_recovery_date, severity]
      );

      // Update player status to injured
      await pool.execute(
        'UPDATE players SET status = "injured" WHERE player_id = ?',
        [player_id]
      );

      res.status(201).json({
        success: true,
        message: 'Injury record added successfully.',
        injuryId: result.insertId
      });

    } catch (error) {
      console.error('Add injury error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to add injury record.'
      });
    }
  },

  // Get player statistics
  getPlayerStats: async (req, res) => {
    try {
      const playerId = req.params.id;
      const stats = await Player.getStats(playerId);

      res.json({
        success: true,
        stats
      });

    } catch (error) {
      console.error('Get player stats error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to fetch player statistics.'
      });
    }
  }
};

module.exports = playerController;