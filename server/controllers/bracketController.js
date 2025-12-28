const Bracket = require('../models/Bracket');

const bracketController = {
  // Generate a new bracket
  generateBracket: async (req, res) => {
    try {
      const bracketData = {
        ...req.body,
        created_by: req.user.user_id
      };

      const result = await Bracket.generateBracket(bracketData);

      res.json({
        success: true,
        message: 'Bracket generated successfully',
        data: result
      });
    } catch (error) {
      console.error('Generate bracket error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to generate bracket'
      });
    }
  },

  // Get bracket details
  getBracketDetails: async (req, res) => {
    try {
      const { bracketId } = req.params;
      
      const bracketDetails = await Bracket.getBracketDetails(bracketId);

      if (!bracketDetails) {
        return res.status(404).json({
          success: false,
          error: 'Bracket not found'
        });
      }

      res.json({
        success: true,
        data: bracketDetails
      });
    } catch (error) {
      console.error('Get bracket details error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get bracket details'
      });
    }
  },

  // Update match result
  updateMatchResult: async (req, res) => {
    try {
      const { bracketMatchId } = req.params;
      const { winner_id, team1_score, team2_score } = req.body;

      const result = await Bracket.updateMatchResult(
        bracketMatchId,
        winner_id,
        team1_score,
        team2_score
      );

      res.json({
        success: true,
        message: 'Match result updated successfully',
        data: result
      });
    } catch (error) {
      console.error('Update match result error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to update match result'
      });
    }
  },

  // Get all brackets for a tournament
  getTournamentBrackets: async (req, res) => {
    try {
      const { tournamentId } = req.params;
      
      const brackets = await Bracket.getTournamentBrackets(tournamentId);

      res.json({
        success: true,
        count: brackets.length,
        data: brackets
      });
    } catch (error) {
      console.error('Get tournament brackets error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get tournament brackets'
      });
    }
  },

  // Delete bracket
  deleteBracket: async (req, res) => {
    try {
      const { bracketId } = req.params;
      
      await Bracket.deleteBracket(bracketId);

      res.json({
        success: true,
        message: 'Bracket deleted successfully'
      });
    } catch (error) {
      console.error('Delete bracket error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to delete bracket'
      });
    }
  },

  // Get bracket visualization data
  getBracketVisualization: async (req, res) => {
    try {
      const { bracketId } = req.params;
      
      const bracketDetails = await Bracket.getBracketDetails(bracketId);

      if (!bracketDetails) {
        return res.status(404).json({
          success: false,
          error: 'Bracket not found'
        });
      }

      res.json({
        success: true,
        data: bracketDetails
      });
    } catch (error) {
      console.error('Get bracket visualization error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get bracket visualization'
      });
    }
  },

  // Get available bracket types
  getBracketTypes: async (req, res) => {
    try {
      const bracketTypes = [
        {
          id: 'single_elimination',
          name: 'Single Elimination',
          description: 'Lose once and you\'re out',
          min_teams: 2,
          max_teams: 64
        },
        {
          id: 'double_elimination',
          name: 'Double Elimination',
          description: 'Teams get a second chance after one loss',
          min_teams: 4,
          max_teams: 32
        },
        {
          id: 'round_robin',
          name: 'Round Robin',
          description: 'Every team plays every other team',
          min_teams: 3,
          max_teams: 12
        }
      ];

      res.json({
        success: true,
        data: bracketTypes
      });
    } catch (error) {
      console.error('Get bracket types error:', error);
      res.status(500).json({
        success: false,
        error: 'Failed to get bracket types'
      });
    }
  }
};

module.exports = bracketController;