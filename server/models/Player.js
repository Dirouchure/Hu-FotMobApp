const { pool } = require('../config/database');

class Player {
  // Create new player (REQ-2)
  static async create(playerData) {
    const {
      team_id,
      full_name,
      player_number,
      position,
      student_id,
      student_email,
      phone,
      date_of_birth,
      is_captain = false,
      is_vice_captain = false,
      emergency_contact,
      blood_group,
      jersey_size,
      preferred_foot
    } = playerData;

    try {
      // Check if player number is unique in team
      const [existing] = await pool.execute(
        'SELECT player_id FROM players WHERE team_id = ? AND player_number = ?',
        [team_id, player_number]
      );

      if (existing.length > 0) {
        throw new Error(`Player number ${player_number} already exists in this team`);
      }

      // Check if student ID is unique
      if (student_id) {
        const [existingStudent] = await pool.execute(
          'SELECT player_id FROM players WHERE student_id = ?',
          [student_id]
        );

        if (existingStudent.length > 0) {
          throw new Error(`Student ID ${student_id} already registered`);
        }
      }

      const [result] = await pool.execute(
        `INSERT INTO players (
          team_id, full_name, player_number, position, student_id, 
          student_email, phone, date_of_birth, is_captain, is_vice_captain,
          emergency_contact, blood_group, jersey_size, preferred_foot
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          team_id, full_name, player_number, position, student_id,
          student_email, phone, date_of_birth, is_captain, is_vice_captain,
          emergency_contact, blood_group, jersey_size, preferred_foot
        ]
      );

      // Record the transfer/registration
      await pool.execute(
        `INSERT INTO player_transfers (
          player_id, from_team_id, to_team_id, transfer_date, transfer_type
        ) VALUES (?, NULL, ?, CURDATE(), 'registration')`,
        [result.insertId, team_id]
      );

      return result.insertId;
    } catch (error) {
      throw error;
    }
  }

  // Get all players with team info
  static async findAll(filters = {}) {
    let query = `
      SELECT 
        p.*,
        t.name as team_name,
        t.department as team_department,
        t.team_color,
        pp.position_name
      FROM players p
      LEFT JOIN teams t ON p.team_id = t.team_id
      LEFT JOIN player_positions pp ON p.position = pp.position_code
      WHERE p.is_active_player = TRUE
    `;

    const params = [];
    
    if (filters.team_id) {
      query += ' AND p.team_id = ?';
      params.push(filters.team_id);
    }
    
    if (filters.position) {
      query += ' AND p.position = ?';
      params.push(filters.position);
    }
    
    if (filters.status) {
      query += ' AND p.status = ?';
      params.push(filters.status);
    }
    
    if (filters.search) {
      query += ' AND (p.full_name LIKE ? OR p.student_id LIKE ?)';
      params.push(`%${filters.search}%`, `%${filters.search}%`);
    }

    query += ' ORDER BY p.team_id, p.player_number';

    const [rows] = await pool.execute(query, params);
    return rows;
  }

  // Get player by ID with detailed info
  static async findById(id) {
    const [players] = await pool.execute(
      `SELECT 
        p.*,
        t.name as team_name,
        t.department as team_department,
        t.coach_name,
        t.team_color,
        pp.position_name,
        (SELECT COUNT(*) FROM player_match_stats WHERE player_id = p.player_id) as total_matches,
        (SELECT SUM(goals) FROM player_match_stats WHERE player_id = p.player_id) as total_goals,
        (SELECT SUM(assists) FROM player_match_stats WHERE player_id = p.player_id) as total_assists
      FROM players p
      LEFT JOIN teams t ON p.team_id = t.team_id
      LEFT JOIN player_positions pp ON p.position = pp.position_code
      WHERE p.player_id = ?`,
      [id]
    );

    if (players.length === 0) {
      return null;
    }

    // Get player transfer history
    const [transfers] = await pool.execute(
      `SELECT 
        pt.*,
        ft.name as from_team_name,
        tt.name as to_team_name
      FROM player_transfers pt
      LEFT JOIN teams ft ON pt.from_team_id = ft.team_id
      LEFT JOIN teams tt ON pt.to_team_id = tt.team_id
      WHERE pt.player_id = ?
      ORDER BY pt.transfer_date DESC`,
      [id]
    );

    // Get player injuries
    const [injuries] = await pool.execute(
      'SELECT * FROM player_injuries WHERE player_id = ? ORDER BY date_injured DESC',
      [id]
    );

    // Get recent match stats
    const [recentStats] = await pool.execute(
      `SELECT 
        pms.*,
        m.match_date,
        m.home_team_id,
        m.away_team_id,
        ht.name as home_team,
        at.name as away_team
      FROM player_match_stats pms
      JOIN matches m ON pms.match_id = m.match_id
      LEFT JOIN teams ht ON m.home_team_id = ht.team_id
      LEFT JOIN teams at ON m.away_team_id = at.team_id
      WHERE pms.player_id = ?
      ORDER BY m.match_date DESC
      LIMIT 5`,
      [id]
    );

    return {
      ...players[0],
      transfers,
      injuries,
      recentStats
    };
  }

  // Update player
  static async update(id, playerData) {
    const allowedFields = [
      'full_name', 'player_number', 'position', 'student_id', 'student_email',
      'phone', 'date_of_birth', 'is_captain', 'is_vice_captain', 'status',
      'emergency_contact', 'blood_group', 'medical_notes', 'jersey_size',
      'preferred_foot', 'is_active_player'
    ];

    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (playerData[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(playerData[field]);
      }
    }

    if (updates.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(id);

    const [result] = await pool.execute(
      `UPDATE players SET ${updates.join(', ')} WHERE player_id = ?`,
      values
    );

    return result.affectedRows > 0;
  }

  // Delete player (soft delete)
  static async delete(id) {
    const [result] = await pool.execute(
      'UPDATE players SET is_active_player = FALSE, status = "inactive" WHERE player_id = ?',
      [id]
    );

    return result.affectedRows > 0;
  }

  // Transfer player to another team
  static async transfer(playerId, toTeamId, transferData) {
    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Get current team
      const [players] = await connection.execute(
        'SELECT team_id FROM players WHERE player_id = ?',
        [playerId]
      );

      if (players.length === 0) {
        throw new Error('Player not found');
      }

      const fromTeamId = players[0].team_id;

      // Update player team
      await connection.execute(
        'UPDATE players SET team_id = ? WHERE player_id = ?',
        [toTeamId, playerId]
      );

      // Record transfer
      await connection.execute(
        `INSERT INTO player_transfers (
          player_id, from_team_id, to_team_id, transfer_date, 
          transfer_type, reason, created_by
        ) VALUES (?, ?, ?, CURDATE(), ?, ?, ?)`,
        [
          playerId, fromTeamId, toTeamId,
          transferData.transfer_type || 'transfer',
          transferData.reason,
          transferData.created_by
        ]
      );

      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  // Get player statistics summary
  static async getStats(playerId) {
    const [stats] = await pool.execute(
      `SELECT 
        COUNT(*) as total_matches,
        SUM(minutes_played) as total_minutes,
        SUM(goals) as total_goals,
        SUM(assists) as total_assists,
        SUM(shots) as total_shots,
        SUM(shots_on_target) as total_shots_on_target,
        AVG(pass_accuracy) as avg_pass_accuracy,
        SUM(tackles) as total_tackles,
        SUM(interceptions) as total_interceptions,
        SUM(yellow_cards) as total_yellow_cards,
        SUM(red_cards) as total_red_cards,
        AVG(rating) as avg_rating
      FROM player_match_stats
      WHERE player_id = ?`,
      [playerId]
    );

    return stats[0];
  }

  // Get all positions
  static async getPositions() {
    const [positions] = await pool.execute(
      'SELECT * FROM player_positions ORDER BY position_code'
    );
    return positions;
  }

  // Search players
  static async search(searchTerm) {
    const [players] = await pool.execute(
      `SELECT 
        p.player_id, p.full_name, p.player_number, p.position,
        p.student_id, p.status,
        t.name as team_name, t.team_color,
        pp.position_name
      FROM players p
      LEFT JOIN teams t ON p.team_id = t.team_id
      LEFT JOIN player_positions pp ON p.position = pp.position_code
      WHERE p.is_active_player = TRUE 
        AND (p.full_name LIKE ? OR p.student_id LIKE ? OR t.name LIKE ?)
      ORDER BY p.full_name
      LIMIT 50`,
      [`%${searchTerm}%`, `%${searchTerm}%`, `%${searchTerm}%`]
    );
    return players;
  }
}

module.exports = Player;