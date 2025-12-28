const { pool } = require('../config/database');

class Match {
  // Create new match fixture (REQ-6)
  static async create(matchData) {
    const {
      tournament_id,
      home_team_id,
      away_team_id,
      venue_id,
      match_date,
      match_time,
      round = 'Group Stage',
      group_name,
      referee_name,
      match_duration = 90,
      halftime_duration = 15
    } = matchData;

    try {
      // Check for scheduling conflicts (REQ-7)
      const [conflicts] = await pool.execute(
        `SELECT match_id FROM matches 
         WHERE match_date = ? 
           AND match_time = ?
           AND venue_id = ?
           AND status IN ('scheduled', 'ongoing')`,
        [match_date, match_time, venue_id]
      );

      if (conflicts.length > 0) {
        throw new Error('Venue is already booked at this time');
      }

      // Check if teams are available (no matches at same time)
      const [teamConflicts] = await pool.execute(
        `SELECT match_id FROM matches 
         WHERE match_date = ? 
           AND match_time = ?
           AND (home_team_id = ? OR away_team_id = ? OR home_team_id = ? OR away_team_id = ?)
           AND status IN ('scheduled', 'ongoing')`,
        [match_date, match_time, home_team_id, home_team_id, away_team_id, away_team_id]
      );

      if (teamConflicts.length > 0) {
        throw new Error('One or both teams already have a match scheduled at this time');
      }

      const [result] = await pool.execute(
        `INSERT INTO matches (
          tournament_id, home_team_id, away_team_id, venue_id, 
          match_date, match_time, round, group_name, referee_name,
          match_duration, halftime_duration, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled')`,
        [
          tournament_id, home_team_id, away_team_id, venue_id,
          match_date, match_time, round, group_name, referee_name,
          match_duration, halftime_duration
        ]
      );

      return result.insertId;
    } catch (error) {
      throw error;
    }
  }

  // Get all matches with filters
  static async findAll(filters = {}) {
    let query = `
      SELECT 
        m.*,
        ht.name as home_team_name,
        ht.team_color as home_team_color,
        at.name as away_team_name,
        at.team_color as away_team_color,
        v.name as venue_name,
        v.location as venue_location,
        t.name as tournament_name,
        COUNT(DISTINCT o.official_id) as officials_count,
        COUNT(DISTINCT l.lineup_id) as players_count
      FROM matches m
      LEFT JOIN teams ht ON m.home_team_id = ht.team_id
      LEFT JOIN teams at ON m.away_team_id = at.team_id
      LEFT JOIN venues v ON m.venue_id = v.venue_id
      LEFT JOIN tournaments t ON m.tournament_id = t.tournament_id
      LEFT JOIN match_officials o ON m.match_id = o.match_id
      LEFT JOIN match_lineups l ON m.match_id = l.match_id
      WHERE 1=1
    `;

    const params = [];
    
    if (filters.tournament_id) {
      query += ' AND m.tournament_id = ?';
      params.push(filters.tournament_id);
    }
    
    if (filters.status) {
      if (filters.status === 'upcoming') {
        query += ' AND m.status = "scheduled" AND m.match_date >= CURDATE()';
      } else if (filters.status === 'live') {
        query += ' AND m.status = "ongoing"';
      } else if (filters.status === 'completed') {
        query += ' AND m.status = "completed"';
      } else if (filters.status === 'past') {
        query += ' AND m.status = "completed" AND m.match_date < CURDATE()';
      } else {
        query += ' AND m.status = ?';
        params.push(filters.status);
      }
    }
    
    if (filters.date_from) {
      query += ' AND m.match_date >= ?';
      params.push(filters.date_from);
    }
    
    if (filters.date_to) {
      query += ' AND m.match_date <= ?';
      params.push(filters.date_to);
    }
    
    if (filters.team_id) {
      query += ' AND (m.home_team_id = ? OR m.away_team_id = ?)';
      params.push(filters.team_id, filters.team_id);
    }
    
    if (filters.round) {
      query += ' AND m.round = ?';
      params.push(filters.round);
    }
    
    if (filters.group_name) {
      query += ' AND m.group_name = ?';
      params.push(filters.group_name);
    }

    query += ' GROUP BY m.match_id ORDER BY m.match_date, m.match_time';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  // Get match by ID with detailed info
  static async findById(id) {
    const [matches] = await pool.execute(
      `SELECT 
        m.*,
        ht.name as home_team_name,
        ht.team_color as home_team_color,
        ht.coach_name as home_team_coach,
        at.name as away_team_name,
        at.team_color as away_team_color,
        at.coach_name as away_team_coach,
        v.name as venue_name,
        v.location as venue_location,
        v.capacity,
        v.surface_type,
        t.name as tournament_name,
        t.year as tournament_year
      FROM matches m
      LEFT JOIN teams ht ON m.home_team_id = ht.team_id
      LEFT JOIN teams at ON m.away_team_id = at.team_id
      LEFT JOIN venues v ON m.venue_id = v.venue_id
      LEFT JOIN tournaments t ON m.tournament_id = t.tournament_id
      WHERE m.match_id = ?`,
      [id]
    );

    if (matches.length === 0) {
      return null;
    }

    const match = matches[0];

    // Get match officials
    const [officials] = await pool.execute(
      'SELECT * FROM match_officials WHERE match_id = ? ORDER BY FIELD(official_type, "referee", "assistant_referee_1", "assistant_referee_2", "fourth_official", "var", "match_commissioner")',
      [id]
    );

    // Get lineups
    const [lineups] = await pool.execute(
      `SELECT 
        l.*,
        p.full_name,
        p.position as player_position
      FROM match_lineups l
      JOIN players p ON l.player_id = p.player_id
      WHERE l.match_id = ?
      ORDER BY l.is_starting DESC, l.position`,
      [id]
    );

    // Get match events
    const [events] = await pool.execute(
      `SELECT 
        me.*,
        p.full_name as player_name,
        p.player_number,
        t.name as team_name
      FROM match_events me
      JOIN players p ON me.player_id = p.player_id
      JOIN teams t ON me.team_id = t.team_id
      WHERE me.match_id = ?
      ORDER BY me.minute`,
      [id]
    );

    // Get substitutions
    const [substitutions] = await pool.execute(
      `SELECT 
        ms.*,
        pi.full_name as player_in_name,
        po.full_name as player_out_name,
        t.name as team_name
      FROM match_substitutions ms
      JOIN players pi ON ms.player_in_id = pi.player_id
      JOIN players po ON ms.player_out_id = po.player_id
      JOIN teams t ON ms.team_id = t.team_id
      WHERE ms.match_id = ?
      ORDER BY ms.substitution_minute`,
      [id]
    );

    // Get head-to-head statistics
    const [headToHead] = await pool.execute(
      `SELECT 
        COUNT(*) as total_matches,
        SUM(CASE WHEN home_score > away_score AND home_team_id = ? THEN 1 ELSE 0 END) as home_wins,
        SUM(CASE WHEN away_score > home_score AND away_team_id = ? THEN 1 ELSE 0 END) as away_wins,
        SUM(CASE WHEN home_score = away_score THEN 1 ELSE 0 END) as draws,
        SUM(home_score) as total_home_goals,
        SUM(away_score) as total_away_goals
      FROM matches 
      WHERE ((home_team_id = ? AND away_team_id = ?) OR (home_team_id = ? AND away_team_id = ?))
        AND status = 'completed'`,
      [match.home_team_id, match.away_team_id, match.home_team_id, match.away_team_id, match.away_team_id, match.home_team_id]
    );

    return {
      ...match,
      officials,
      lineups,
      events,
      substitutions,
      headToHead: headToHead[0] || {}
    };
  }

  // Update match
  static async update(id, matchData) {
    const allowedFields = [
      'venue_id', 'match_date', 'match_time', 'round', 'group_name',
      'referee_name', 'status', 'home_score', 'away_score', 'attendance',
      'weather_conditions', 'notes', 'match_duration', 'halftime_duration',
      'weather_forecast', 'pitch_condition'
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (matchData[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(matchData[field]);
      }
    }

    if (updates.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(id);

    const [result] = await pool.execute(
      `UPDATE matches SET ${updates.join(', ')} WHERE match_id = ?`,
      values
    );

    return result.affectedRows > 0;
  }

  // Delete match
  static async delete(id) {
    const [result] = await pool.execute(
      'DELETE FROM matches WHERE match_id = ?',
      [id]
    );

    return result.affectedRows > 0;
  }

  // Reschedule match
  static async reschedule(matchId, newDate, newTime, reason) {
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Get original match
      const [matches] = await connection.execute(
        'SELECT * FROM matches WHERE match_id = ?',
        [matchId]
      );

      if (matches.length === 0) {
        throw new Error('Match not found');
      }

      const originalMatch = matches[0];

      // Create new match as rescheduled
      const [result] = await connection.execute(
        `INSERT INTO matches (
          tournament_id, home_team_id, away_team_id, venue_id, 
          match_date, match_time, round, group_name, referee_name,
          status, is_rescheduled, original_match_id, reschedule_reason
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', TRUE, ?, ?)`,
        [
          originalMatch.tournament_id, originalMatch.home_team_id, originalMatch.away_team_id,
          originalMatch.venue_id, newDate, newTime, originalMatch.round, originalMatch.group_name,
          originalMatch.referee_name, matchId, reason
        ]
      );

      // Cancel original match
      await connection.execute(
        'UPDATE matches SET status = "cancelled" WHERE match_id = ?',
        [matchId]
      );

      await connection.commit();
      return result.insertId;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Start match (change status to ongoing)
  static async startMatch(matchId) {
    const [result] = await pool.execute(
      'UPDATE matches SET status = "ongoing", completed_at = NULL WHERE match_id = ? AND status = "scheduled"',
      [matchId]
    );

    return result.affectedRows > 0;
  }

  // Complete match (change status to completed)
  static async completeMatch(matchId) {
    const [result] = await pool.execute(
      `UPDATE matches 
       SET status = "completed", 
           completed_at = CURRENT_TIMESTAMP 
       WHERE match_id = ? AND status = "ongoing"`,
      [matchId]
    );

    return result.affectedRows > 0;
  }

  // Update match score
  static async updateScore(matchId, homeScore, awayScore) {
    const [result] = await pool.execute(
      'UPDATE matches SET home_score = ?, away_score = ? WHERE match_id = ?',
      [homeScore, awayScore, matchId]
    );

    return result.affectedRows > 0;
  }

  // Add match official
  static async addOfficial(matchId, officialData) {
    const { official_type, official_name, license_number, association } = officialData;

    const [result] = await pool.execute(
      `INSERT INTO match_officials (match_id, official_type, official_name, license_number, association) 
       VALUES (?, ?, ?, ?, ?) 
       ON DUPLICATE KEY UPDATE 
         official_name = VALUES(official_name),
         license_number = VALUES(license_number),
         association = VALUES(association)`,
      [matchId, official_type, official_name, license_number, association]
    );

    return result.insertId;
  }

  // Add player to lineup
  static async addToLineup(matchId, lineupData) {
    const { team_id, player_id, is_starting, position, shirt_number, captain } = lineupData;

    const [result] = await pool.execute(
      `INSERT INTO match_lineups (match_id, team_id, player_id, is_starting, position, shirt_number, captain) 
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [matchId, team_id, player_id, is_starting, position, shirt_number, captain]
    );

    return result.insertId;
  }

  // Get venues availability
  static async getVenueAvailability(venueId, date, time) {
    const [bookings] = await pool.execute(
      `SELECT match_id, match_date, match_time, match_duration 
       FROM matches 
       WHERE venue_id = ? 
         AND match_date = ?
         AND status IN ('scheduled', 'ongoing')
         AND TIME(?) BETWEEN match_time AND DATE_ADD(match_time, INTERVAL match_duration MINUTE)`,
      [venueId, date, time]
    );

    return bookings.length === 0;
  }

  // Generate tournament fixtures (automatic scheduling)
  static async generateFixtures(tournamentId, groupFormat = true) {
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Get tournament teams
      const [teams] = await connection.execute(
        `SELECT tt.team_id, tt.group_name 
         FROM tournament_teams tt
         WHERE tt.tournament_id = ?`,
        [tournamentId]
      );

      if (teams.length < 2) {
        throw new Error('Need at least 2 teams to generate fixtures');
      }

      const fixtures = [];

      if (groupFormat) {
        // Group teams by their groups
        const groups = {};
        teams.forEach(team => {
          if (!groups[team.group_name]) {
            groups[team.group_name] = [];
          }
          groups[team.group_name].push(team.team_id);
        });

        // Generate round-robin fixtures for each group
        for (const [groupName, groupTeams] of Object.entries(groups)) {
          for (let i = 0; i < groupTeams.length; i++) {
            for (let j = i + 1; j < groupTeams.length; j++) {
              fixtures.push({
                tournament_id: tournamentId,
                home_team_id: groupTeams[i],
                away_team_id: groupTeams[j],
                round: 'Group Stage',
                group_name: groupName
              });

              // Return match
              fixtures.push({
                tournament_id: tournamentId,
                home_team_id: groupTeams[j],
                away_team_id: groupTeams[i],
                round: 'Group Stage',
                group_name: groupName
              });
            }
          }
        }
      } else {
        // Knockout format (single elimination)
        for (let i = 0; i < teams.length; i += 2) {
          if (i + 1 < teams.length) {
            fixtures.push({
              tournament_id: tournamentId,
              home_team_id: teams[i].team_id,
              away_team_id: teams[i + 1].team_id,
              round: 'First Round'
            });
          }
        }
      }

      // Insert fixtures
      const insertedFixtures = [];
      for (const fixture of fixtures) {
        const [result] = await connection.execute(
          `INSERT INTO matches (tournament_id, home_team_id, away_team_id, round, group_name, status) 
           VALUES (?, ?, ?, ?, ?, 'scheduled')`,
          [fixture.tournament_id, fixture.home_team_id, fixture.away_team_id, 
           fixture.round, fixture.group_name || null]
        );
        insertedFixtures.push(result.insertId);
      }

      await connection.commit();
      return insertedFixtures;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Get upcoming matches
  static async getUpcoming(limit = 10) {
    const [matches] = await pool.execute(
      `SELECT 
        m.*,
        ht.name as home_team_name,
        at.name as away_team_name,
        v.name as venue_name
      FROM matches m
      LEFT JOIN teams ht ON m.home_team_id = ht.team_id
      LEFT JOIN teams at ON m.away_team_id = at.team_id
      LEFT JOIN venues v ON m.venue_id = v.venue_id
      WHERE m.status = 'scheduled' AND m.match_date >= CURDATE()
      ORDER BY m.match_date, m.match_time
      LIMIT ?`,
      [limit]
    );
    return matches;
  }

  // Get live matches
  static async getLive() {
    const [matches] = await pool.execute(
      `SELECT 
        m.*,
        ht.name as home_team_name,
        at.name as away_team_name,
        v.name as venue_name
      FROM matches m
      LEFT JOIN teams ht ON m.home_team_id = ht.team_id
      LEFT JOIN teams at ON m.away_team_id = at.team_id
      LEFT JOIN venues v ON m.venue_id = v.venue_id
      WHERE m.status = 'ongoing'
      ORDER BY m.match_date, m.match_time`
    );
    return matches;
  }

  // Get today's matches
  static async getToday() {
    const [matches] = await pool.execute(
      `SELECT 
        m.*,
        ht.name as home_team_name,
        at.name as away_team_name,
        v.name as venue_name
      FROM matches m
      LEFT JOIN teams ht ON m.home_team_id = ht.team_id
      LEFT JOIN teams at ON m.away_team_id = at.team_id
      LEFT JOIN venues v ON m.venue_id = v.venue_id
      WHERE m.match_date = CURDATE()
      ORDER BY m.match_time`
    );
    return matches;
  }
}

module.exports = Match;