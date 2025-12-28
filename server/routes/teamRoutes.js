const express = require('express');
const router = express.Router();
const { pool } = require('../config/database');

// GET all teams (REQ-1)
router.get('/', async (req, res) => {
  try {
    const [teams] = await pool.execute(`
      SELECT t.*, COUNT(p.player_id) as player_count 
      FROM teams t 
      LEFT JOIN players p ON t.team_id = p.team_id 
      GROUP BY t.team_id 
      ORDER BY t.name
    `);
    
    res.json({
      success: true,
      count: teams.length,
      teams: teams
    });
  } catch (error) {
    console.error('Error fetching teams:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Failed to fetch teams',
      details: error.message 
    });
  }
});

// GET single team by ID
router.get('/:id', async (req, res) => {
  try {
    const [teams] = await pool.execute(
      'SELECT * FROM teams WHERE team_id = ?', 
      [req.params.id]
    );
    
    if (teams.length === 0) {
      return res.status(404).json({ 
        success: false, 
        error: 'Team not found' 
      });
    }
    
    // Get players for this team
    const [players] = await pool.execute(
      'SELECT * FROM players WHERE team_id = ? ORDER BY player_number',
      [req.params.id]
    );
    
    res.json({
      success: true,
      team: teams[0],
      players: players
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// POST create new team (REQ-1)
router.post('/', async (req, res) => {
  const { name, department, coach_name, team_color } = req.body;
  
  // Validate required fields (REQ-3)
  if (!name || !department) {
    return res.status(400).json({ 
      success: false, 
      error: 'Team name and department are required' 
    });
  }
  
  try {
    const [result] = await pool.execute(
      'INSERT INTO teams (name, department, coach_name, team_color) VALUES (?, ?, ?, ?)',
      [name, department, coach_name || null, team_color || '#007bff']
    );
    
    res.status(201).json({
      success: true,
      message: 'Team created successfully',
      teamId: result.insertId
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      res.status(400).json({ 
        success: false, 
        error: 'Team name already exists' 
      });
    } else {
      res.status(500).json({ error: error.message });
    }
  }
});

module.exports = router;