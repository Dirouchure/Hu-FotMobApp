const { pool } = require('../config/database');

class Venue {
  static async findAll() {
    const [rows] = await pool.execute(
      'SELECT * FROM venues WHERE is_available = TRUE ORDER BY name'
    );
    return rows;
  }

  static async findById(id) {
    const [rows] = await pool.execute(
      'SELECT * FROM venues WHERE venue_id = ?',
      [id]
    );
    return rows[0];
  }

  static async create(venueData) {
    const { name, location, capacity, surface_type } = venueData;
    
    const [result] = await pool.execute(
      'INSERT INTO venues (name, location, capacity, surface_type) VALUES (?, ?, ?, ?)',
      [name, location, capacity, surface_type]
    );
    
    return result.insertId;
  }

  static async update(id, venueData) {
    const allowedFields = ['name', 'location', 'capacity', 'surface_type', 'is_available'];
    const updates = [];
    const values = [];

    for (const field of allowedFields) {
      if (venueData[field] !== undefined) {
        updates.push(`${field} = ?`);
        values.push(venueData[field]);
      }
    }

    if (updates.length === 0) {
      throw new Error('No valid fields to update');
    }

    values.push(id);

    const [result] = await pool.execute(
      `UPDATE venues SET ${updates.join(', ')} WHERE venue_id = ?`,
      values
    );

    return result.affectedRows > 0;
  }

  static async delete(id) {
    const [result] = await pool.execute(
      'DELETE FROM venues WHERE venue_id = ?',
      [id]
    );
    return result.affectedRows > 0;
  }
}

module.exports = Venue;