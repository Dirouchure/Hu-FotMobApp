const { pool } = require('../config/database');

class Bracket {
  // Generate a new bracket
  static async generateBracket(bracketData) {
    try {
      const { tournament_id, bracket_name, bracket_type, team_ids, created_by } = bracketData;
      
      // Create bracket
      const [bracketResult] = await pool.execute(
        `INSERT INTO tournament_brackets 
         (tournament_id, bracket_name, bracket_type, created_by)
         VALUES (?, ?, ?, ?)`,
        [tournament_id, bracket_name, bracket_type, created_by]
      );
      
      const bracketId = bracketResult.insertId;
      
      // Add team seeding
      for (let i = 0; i < team_ids.length; i++) {
        await pool.execute(
          `INSERT INTO bracket_seeding (bracket_id, team_id, seed_number)
           VALUES (?, ?, ?)`,
          [bracketId, team_ids[i], i + 1]
        );
      }
      
      // Generate bracket structure
      await Bracket.generateBracketStructure(bracketId, bracket_type, team_ids);
      
      return { bracket_id: bracketId, message: 'Bracket created successfully' };
    } catch (error) {
      console.error('Generate bracket error:', error);
      throw error;
    }
  }

  // Generate bracket structure
  static async generateBracketStructure(bracketId, bracketType, teamIds) {
    const teamCount = teamIds.length;
    
    if (bracketType === 'single_elimination') {
      // Calculate number of rounds
      const totalRounds = Math.ceil(Math.log2(teamCount));
      
      // Create rounds
      for (let i = 0; i < totalRounds; i++) {
        const roundNumber = i + 1;
        let roundName;
        
        if (roundNumber === totalRounds) roundName = 'Final';
        else if (roundNumber === totalRounds - 1) roundName = 'Semifinals';
        else if (roundNumber === totalRounds - 2) roundName = 'Quarterfinals';
        else roundName = `Round ${roundNumber}`;
        
        await pool.execute(
          `INSERT INTO bracket_rounds (bracket_id, round_number, round_name)
           VALUES (?, ?, ?)`,
          [bracketId, roundNumber, roundName]
        );
      }
      
      // Get first round ID
      const [rounds] = await pool.execute(
        `SELECT round_id FROM bracket_rounds 
         WHERE bracket_id = ? AND round_number = 1`,
        [bracketId]
      );
      
      if (rounds.length === 0) return;
      
      const firstRoundId = rounds[0].round_id;
      const firstRoundMatches = Math.min(teamCount / 2, Math.pow(2, totalRounds - 1));
      
      // Create matches for first round
      for (let i = 0; i < firstRoundMatches; i++) {
        const team1Index = i * 2;
        const team2Index = team1Index + 1;
        
        if (team2Index < teamIds.length) {
          await pool.execute(
            `INSERT INTO bracket_matches 
             (bracket_id, round_id, match_position, team1_id, team2_id, status)
             VALUES (?, ?, ?, ?, ?, 'scheduled')`,
            [bracketId, firstRoundId, i + 1, teamIds[team1Index], teamIds[team2Index]]
          );
        }
      }
    }
    
    return true;
  }

  // Get bracket details
  static async getBracketDetails(bracketId) {
    try {
      const [bracket] = await pool.execute(
        `SELECT 
          tb.*,
          t.name as tournament_name,
          u.username as created_by_username
         FROM tournament_brackets tb
         LEFT JOIN tournaments t ON tb.tournament_id = t.tournament_id
         LEFT JOIN users u ON tb.created_by = u.user_id
         WHERE tb.bracket_id = ?`,
        [bracketId]
      );
      
      if (bracket.length === 0) {
        return null;
      }
      
      // Get rounds
      const [rounds] = await pool.execute(
        `SELECT * FROM bracket_rounds 
         WHERE bracket_id = ? 
         ORDER BY round_number`,
        [bracketId]
      );
      
      // Get matches for each round
      for (const round of rounds) {
        const [matches] = await pool.execute(
          `SELECT 
            bm.*,
            t1.name as team1_name,
            t1.team_color as team1_color,
            t2.name as team2_name,
            t2.team_color as team2_color,
            m.match_date,
            m.match_time,
            v.name as venue_name
           FROM bracket_matches bm
           LEFT JOIN teams t1 ON bm.team1_id = t1.team_id
           LEFT JOIN teams t2 ON bm.team2_id = t2.team_id
           LEFT JOIN matches m ON bm.match_id = m.match_id
           LEFT JOIN venues v ON m.venue_id = v.venue_id
           WHERE bm.bracket_id = ? AND bm.round_id = ?
           ORDER BY bm.match_position`,
          [bracketId, round.round_id]
        );
        
        round.matches = matches;
      }
      
      // Get seeded teams
      const [seededTeams] = await pool.execute(
        `SELECT 
          bs.*,
          t.name as team_name,
          t.team_color
         FROM bracket_seeding bs
         JOIN teams t ON bs.team_id = t.team_id
         WHERE bs.bracket_id = ?
         ORDER BY bs.seed_number`,
        [bracketId]
      );
      
      return {
        bracket: bracket[0],
        rounds,
        seededTeams
      };
    } catch (error) {
      console.error('Get bracket details error:', error);
      throw error;
    }
  }

  // Update match result
  static async updateMatchResult(bracketMatchId, winnerId, team1Score, team2Score) {
    try {
      // Update match result
      await pool.execute(
        `UPDATE bracket_matches 
         SET winner_id = ?, team1_score = ?, team2_score = ?, status = 'completed'
         WHERE bracket_match_id = ?`,
        [winnerId, team1Score, team2Score, bracketMatchId]
      );
      
      return true;
    } catch (error) {
      console.error('Update match result error:', error);
      throw error;
    }
  }

  // Get all brackets for a tournament
  static async getTournamentBrackets(tournamentId) {
    try {
      const [brackets] = await pool.execute(
        `SELECT 
          tb.*,
          COUNT(DISTINCT br.round_id) as round_count,
          COUNT(DISTINCT bm.bracket_match_id) as match_count
         FROM tournament_brackets tb
         LEFT JOIN bracket_rounds br ON tb.bracket_id = br.bracket_id
         LEFT JOIN bracket_matches bm ON tb.bracket_id = bm.bracket_id
         WHERE tb.tournament_id = ?
         GROUP BY tb.bracket_id
         ORDER BY tb.created_at DESC`,
        [tournamentId]
      );
      
      return brackets;
    } catch (error) {
      console.error('Get tournament brackets error:', error);
      throw error;
    }
  }

  // Delete bracket
  static async deleteBracket(bracketId) {
    try {
      await pool.execute(
        'DELETE FROM tournament_brackets WHERE bracket_id = ?',
        [bracketId]
      );
      return true;
    } catch (error) {
      console.error('Delete bracket error:', error);
      throw error;
    }
  }
}

module.exports = Bracket;