const { pool } = require("../config/database");

class LiveMatch {
  // Start a live match session
  static async startLiveMatch(matchId, userId) {
    try {
      // Check if match exists and is scheduled
      const [matchCheck] = await pool.execute(
        "SELECT * FROM matches WHERE match_id = ? AND status = ?",
        [matchId, "scheduled"]
      );

      if (matchCheck.length === 0) {
        throw new Error("Match not found or not scheduled");
      }

      // Create live session
      await pool.execute(
        "INSERT INTO live_match_sessions (match_id, status) VALUES (?, ?)",
        [matchId, "pre_match"]
      );

      // Update match status
      await pool.execute("UPDATE matches SET status = ? WHERE match_id = ?", [
        "ongoing",
        matchId,
      ]);

      // Initialize statistics for both teams
      const match = matchCheck[0];
      const statTypes = [
        "possession",
        "shots",
        "shots_on_target",
        "corners",
        "fouls",
        "offsides",
        "yellow_cards",
        "red_cards",
        "passes",
        "pass_accuracy",
      ];

      for (const statType of statTypes) {
        // Home team
        await pool.execute(
          `INSERT INTO match_statistics (match_id, team_id, stat_type, stat_value)
           VALUES (?, ?, ?, ?)`,
          [
            matchId,
            match.home_team_id,
            statType,
            statType === "possession" ? 50 : 0,
          ]
        );

        // Away team
        await pool.execute(
          `INSERT INTO match_statistics (match_id, team_id, stat_type, stat_value)
           VALUES (?, ?, ?, ?)`,
          [
            matchId,
            match.away_team_id,
            statType,
            statType === "possession" ? 50 : 0,
          ]
        );
      }

      return { success: true, message: "Live match started" };
    } catch (error) {
      console.error("Start live match error:", error);
      throw error;
    }
  }

  // Add match event
  static async addMatchEvent(eventData) {
    try {
      const {
        match_id,
        event_type,
        minute,
        extra_minute = 0,
        player_id,
        secondary_player_id,
        team_id,
        description,
      } = eventData;

      // Validate minute
      if (minute < 0 || minute > 130) {
        throw new Error("Invalid minute value");
      }

      // Check if match is live
      const [liveSession] = await pool.execute(
        "SELECT * FROM live_match_sessions WHERE match_id = ? AND ended_at IS NULL",
        [match_id]
      );

      if (liveSession.length === 0) {
        throw new Error("Match is not live");
      }

      // Add event
      const [result] = await pool.execute(
        `INSERT INTO match_events 
          (match_id, event_type, minute, extra_minute, player_id, secondary_player_id, team_id, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          match_id,
          event_type,
          minute,
          extra_minute,
          player_id,
          secondary_player_id,
          team_id,
          description,
        ]
      );

      // Update match score for goals
      if (event_type === "goal") {
        const match = await LiveMatch.getMatchDetails(match_id);
        const isHomeTeam = team_id === match.home_team_id;

        if (isHomeTeam) {
          await pool.execute(
            "UPDATE matches SET home_score = home_score + 1 WHERE match_id = ?",
            [match_id]
          );
        } else {
          await pool.execute(
            "UPDATE matches SET away_score = away_score + 1 WHERE match_id = ?",
            [match_id]
          );
        }
      }

      // Update statistics
      await LiveMatch.updateStatistics(match_id, team_id, event_type);

      return { success: true, event_id: result.insertId };
    } catch (error) {
      console.error("Add match event error:", error);
      throw error;
    }
  }

  // Update match statistics
  static async updateStatistics(matchId, teamId, eventType) {
    const statUpdates = {
      goal: { shots_on_target: 1 },
      yellow_card: { yellow_cards: 1 },
      red_card: { red_cards: 1 },
      corner: { corners: 1 },
      offside: { offsides: 1 },
      foul: { fouls: 1 },
    };

    if (statUpdates[eventType]) {
      for (const [statType, increment] of Object.entries(
        statUpdates[eventType]
      )) {
        await pool.execute(
          `UPDATE match_statistics 
           SET stat_value = stat_value + ? 
           WHERE match_id = ? AND team_id = ? AND stat_type = ?`,
          [increment, matchId, teamId, statType]
        );
      }
    }
  }

  // Get live match details
  static async getLiveMatchDetails(matchId) {
    try {
      const [match] = await pool.execute(
        `SELECT 
          m.*,
          ht.name as home_team_name,
          ht.team_color as home_team_color,
          at.name as away_team_name,
          at.team_color as away_team_color,
          v.name as venue_name,
          v.location as venue_location,
          ls.status as live_status,
          ls.current_minute,
          ls.added_time
        FROM matches m
        JOIN teams ht ON m.home_team_id = ht.team_id
        JOIN teams at ON m.away_team_id = at.team_id
        LEFT JOIN venues v ON m.venue_id = v.venue_id
        LEFT JOIN live_match_sessions ls ON m.match_id = ls.match_id AND ls.ended_at IS NULL
        WHERE m.match_id = ?`,
        [matchId]
      );

      if (match.length === 0) {
        return null;
      }

      // Get match events
      const [events] = await pool.execute(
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
        ORDER BY me.minute DESC, me.extra_minute DESC, me.created_at DESC`,
        [matchId]
      );

      // Get statistics
      const [stats] = await pool.execute(
        `SELECT 
          ms.stat_type,
          ms.stat_value,
          t.name as team_name,
          t.team_id
        FROM match_statistics ms
        JOIN teams t ON ms.team_id = t.team_id
        WHERE ms.match_id = ?
        ORDER BY ms.stat_type, t.team_id`,
        [matchId]
      );

      // Format statistics
      const statistics = {};
      stats.forEach((stat) => {
        if (!statistics[stat.stat_type]) {
          statistics[stat.stat_type] = {};
        }
        statistics[stat.stat_type][stat.team_name] = stat.stat_value;
      });

      // Get commentary
      const [commentary] = await pool.execute(
        `SELECT * FROM match_commentary 
         WHERE match_id = ? 
         ORDER BY minute DESC, extra_minute DESC 
         LIMIT 20`,
        [matchId]
      );

      return {
        match: match[0],
        events,
        statistics,
        commentary,
      };
    } catch (error) {
      console.error("Get live match details error:", error);
      throw error;
    }
  }

  // Update live match status
  static async updateMatchStatus(
    matchId,
    status,
    currentMinute = null,
    addedTime = null
  ) {
    try {
      const updates = [];
      const params = [];

      updates.push("status = ?");
      params.push(status);

      if (currentMinute !== null) {
        updates.push("current_minute = ?");
        params.push(currentMinute);
      }

      if (addedTime !== null) {
        updates.push("added_time = ?");
        params.push(addedTime);
      }

      params.push(matchId);

      const [result] = await pool.execute(
        `UPDATE live_match_sessions 
         SET ${updates.join(", ")} 
         WHERE match_id = ? AND ended_at IS NULL`,
        params
      );

      // If match is completed, update match status
      if (status === "completed") {
        await pool.execute(
          "UPDATE live_match_sessions SET ended_at = NOW() WHERE match_id = ?",
          [matchId]
        );
        await pool.execute("UPDATE matches SET status = ? WHERE match_id = ?", [
          "completed",
          matchId,
        ]);
      }

      return result.affectedRows > 0;
    } catch (error) {
      console.error("Update match status error:", error);
      throw error;
    }
  }

  // Add commentary
  static async addCommentary(commentaryData) {
    try {
      const {
        match_id,
        minute,
        extra_minute = 0,
        commentary,
        is_important = false,
        commentator_id,
      } = commentaryData;

      const [result] = await pool.execute(
        `INSERT INTO match_commentary 
          (match_id, minute, extra_minute, commentary, is_important, commentator_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          match_id,
          minute,
          extra_minute,
          commentary,
          is_important,
          commentator_id,
        ]
      );

      return { success: true, commentary_id: result.insertId };
    } catch (error) {
      console.error("Add commentary error:", error);
      throw error;
    }
  }

  // Get all live matches
  static async getAllLiveMatches() {
    try {
      const [liveMatches] = await pool.execute(
        `SELECT 
          m.*,
          ht.name as home_team_name,
          ht.team_color as home_team_color,
          at.name as away_team_name,
          at.team_color as away_team_color,
          ls.status as live_status,
          ls.current_minute,
          ls.added_time
        FROM matches m
        JOIN teams ht ON m.home_team_id = ht.team_id
        JOIN teams at ON m.away_team_id = at.team_id
        JOIN live_match_sessions ls ON m.match_id = ls.match_id
        WHERE ls.ended_at IS NULL
        ORDER BY m.match_date, m.match_time`
      );

      return liveMatches;
    } catch (error) {
      console.error("Get all live matches error:", error);
      throw error;
    }
  }

  // End live match
  static async endLiveMatch(matchId, userId) {
    try {
      await pool.execute(
        "UPDATE live_match_sessions SET ended_at = NOW(), status = ? WHERE match_id = ?",
        ["completed", matchId]
      );

      await pool.execute("UPDATE matches SET status = ? WHERE match_id = ?", [
        "completed",
        matchId,
      ]);

      return { success: true, message: "Live match ended" };
    } catch (error) {
      console.error("End live match error:", error);
      throw error;
    }
  }

  // Get match timeline
  static async getMatchTimeline(matchId) {
    try {
      const [events] = await pool.execute(
        `SELECT 
          me.event_id,
          me.event_type,
          me.minute,
          me.extra_minute,
          me.description,
          p.full_name as player_name,
          p.jersey_number,
          t.name as team_name,
          t.team_id,
          t.team_color,
          sp.full_name as secondary_player_name
        FROM match_events me
        LEFT JOIN players p ON me.player_id = p.player_id
        LEFT JOIN players sp ON me.secondary_player_id = sp.player_id
        LEFT JOIN teams t ON me.team_id = t.team_id
        WHERE me.match_id = ?
        ORDER BY me.minute ASC, me.extra_minute ASC, me.created_at ASC`,
        [matchId]
      );

      // Group events by half
      const timeline = {
        firstHalf: [],
        halftime: [],
        secondHalf: [],
      };

      events.forEach((event) => {
        if (event.minute <= 45) {
          timeline.firstHalf.push(event);
        } else if (event.minute <= 90) {
          timeline.secondHalf.push(event);
        } else {
          timeline.secondHalf.push(event); // Extra time
        }
      });

      return timeline;
    } catch (error) {
      console.error("Get match timeline error:", error);
      throw error;
    }
  }
}

module.exports = LiveMatch;
