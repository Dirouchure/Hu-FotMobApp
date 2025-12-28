const LiveMatch = require('../models/LiveMatch');

const liveMatchController = {
  // Start live match
  startLiveMatch: async (req, res) => {
    try {
      const { match_id } = req.body;
      const userId = req.user.user_id;

      if (!match_id) {
        return res.status(400).json({
          success: false,
          error: 'Match ID is required'
        });
      }

      const result = await LiveMatch.startLiveMatch(match_id, userId);

      // Emit socket event
      req.io.emit('live-match-started', { match_id });
      req.io.to(`match-${match_id}`).emit('match-status-updated', {
        status: 'ongoing',
        started_at: new Date().toISOString()
      });

      res.json({
        success: true,
        message: 'Live match started successfully',
        data: result
      });
    } catch (error) {
      console.error('Start live match error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to start live match'
      });
    }
  },

  // Add match event
  addMatchEvent: async (req, res) => {
    try {
      const eventData = {
        ...req.body,
        user_id: req.user.user_id
      };

      const result = await LiveMatch.addMatchEvent(eventData);

      // Get updated match details
      const matchDetails = await LiveMatch.getLiveMatchDetails(eventData.match_id);

      // Emit socket event
      req.io.to(`match-${eventData.match_id}`).emit('match-event-added', {
        event: result,
        matchDetails
      });

      res.json({
        success: true,
        message: 'Match event added successfully',
        data: result
      });
    } catch (error) {
      console.error('Add match event error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to add match event'
      });
    }
  },

  // Get live match details
  getLiveMatchDetails: async (req, res) => {
    try {
      const { matchId } = req.params;
      
      const matchDetails = await LiveMatch.getLiveMatchDetails(matchId);

      if (!matchDetails) {
        return res.status(404).json({
          success: false,
          error: 'Match not found or not live'
        });
      }

      res.json({
        success: true,
        data: matchDetails
      });
    } catch (error) {
      console.error('Get live match details error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get match details'
      });
    }
  },

  // Update match status
  updateMatchStatus: async (req, res) => {
    try {
      const { match_id, status, current_minute, added_time } = req.body;

      const result = await LiveMatch.updateMatchStatus(
        match_id, 
        status, 
        current_minute, 
        added_time
      );

      // Emit socket event
      req.io.to(`match-${match_id}`).emit('match-status-updated', {
        status,
        current_minute,
        added_time,
        updated_at: new Date().toISOString()
      });

      res.json({
        success: true,
        message: 'Match status updated successfully',
        data: result
      });
    } catch (error) {
      console.error('Update match status error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to update match status'
      });
    }
  },

  // Add commentary
  addCommentary: async (req, res) => {
    try {
      const commentaryData = {
        ...req.body,
        commentator_id: req.user.user_id
      };

      const result = await LiveMatch.addCommentary(commentaryData);

      // Emit socket event
      req.io.to(`match-${commentaryData.match_id}`).emit('commentary-added', {
        commentary: result,
        commentator: req.user.username
      });

      res.json({
        success: true,
        message: 'Commentary added successfully',
        data: result
      });
    } catch (error) {
      console.error('Add commentary error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to add commentary'
      });
    }
  },

  // Get all live matches
  getAllLiveMatches: async (req, res) => {
    try {
      const liveMatches = await LiveMatch.getAllLiveMatches();

      res.json({
        success: true,
        count: liveMatches.length,
        data: liveMatches
      });
    } catch (error) {
      console.error('Get all live matches error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get live matches'
      });
    }
  },

  // End live match
  endLiveMatch: async (req, res) => {
    try {
      const { match_id } = req.body;
      const userId = req.user.user_id;

      const result = await LiveMatch.endLiveMatch(match_id, userId);

      // Emit socket event
      req.io.emit('live-match-ended', { match_id });
      req.io.to(`match-${match_id}`).emit('match-ended', {
        ended_at: new Date().toISOString()
      });

      res.json({
        success: true,
        message: 'Live match ended successfully',
        data: result
      });
    } catch (error) {
      console.error('End live match error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to end live match'
      });
    }
  },

  // Get match timeline
  getMatchTimeline: async (req, res) => {
    try {
      const { matchId } = req.params;
      
      const timeline = await LiveMatch.getMatchTimeline(matchId);

      res.json({
        success: true,
        data: timeline
      });
    } catch (error) {
      console.error('Get match timeline error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to get match timeline'
      });
    }
  },

  // Update match statistics
  updateStatistics: async (req, res) => {
    try {
      const { match_id, team_id, statistics } = req.body;

      // Validate required fields
      if (!match_id || !team_id || !statistics) {
        return res.status(400).json({
          success: false,
          error: 'Match ID, team ID, and statistics are required'
        });
      }

      // Update each statistic
      for (const [stat_type, stat_value] of Object.entries(statistics)) {
        await LiveMatch.updateStatistics(match_id, team_id, {
          stat_type,
          stat_value
        });
      }

      // Get updated statistics
      const matchDetails = await LiveMatch.getLiveMatchDetails(match_id);

      // Emit socket event
      req.io.to(`match-${match_id}`).emit('statistics-updated', {
        statistics: matchDetails.statistics
      });

      res.json({
        success: true,
        message: 'Statistics updated successfully',
        data: matchDetails.statistics
      });
    } catch (error) {
      console.error('Update statistics error:', error);
      res.status(500).json({
        success: false,
        error: error.message || 'Failed to update statistics'
      });
    }
  }
};

module.exports = liveMatchController;