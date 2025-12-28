const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

dotenv.config();

console.log('🔌 Database connection attempt...');
console.log('Host:', process.env.DB_HOST);
console.log('Database:', process.env.DB_NAME);
console.log('User:', process.env.DB_USER);

// Create connection pool (better performance)
const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '', // Empty if no password
  database: process.env.DB_NAME || 'hu_fotmob_db',
  port: process.env.DB_PORT || 3306,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 0
});

// Test database connection
const testConnection = async () => {
  let connection;
  try {
    connection = await pool.getConnection();
    console.log('✅ Database connected successfully!');
    
    // Check if database exists
    const [rows] = await connection.execute('SHOW TABLES');
    console.log(`📊 Found ${rows.length} tables in database`);
    
    // List tables
    rows.forEach(row => {
      console.log(`   - ${Object.values(row)[0]}`);
    });
    
    connection.release();
    return { connected: true, tables: rows.length };
  } catch (error) {
    console.error('❌ Database connection failed!');
    console.error('Error details:', error.message);
    console.error('Error code:', error.code);
    
    // Provide troubleshooting tips
    if (error.code === 'ER_ACCESS_DENIED_ERROR') {
      console.log('\n💡 TROUBLESHOOTING:');
      console.log('1. Check your MySQL username/password in .env file');
      console.log('2. Try: mysql -u root -p (to test login)');
      console.log('3. If no password, set DB_PASSWORD="" in .env');
    } else if (error.code === 'ER_BAD_DB_ERROR') {
      console.log('\n💡 TROUBLESHOOTING:');
      console.log('1. Database "hu_fotmob_db" does not exist');
      console.log('2. Run: mysql -u root -p < database/schema.sql');
    }
    
    if (connection) connection.release();
    return { connected: false, error: error.message };
  }
};

// Export for use in other files
module.exports = {
  pool,
  testConnection,
  
  // Helper function to execute queries
  executeQuery: async (sql, params = []) => {
    try {
      const [rows] = await pool.execute(sql, params);
      return rows;
    } catch (error) {
      console.error('Query error:', error.message);
      throw error;
    }
  }
};