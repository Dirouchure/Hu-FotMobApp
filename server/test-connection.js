const { testConnection } = require('./config/database');
const dotenv = require('dotenv');

dotenv.config();

async function runTests() {
  console.log('🔍 Testing Database Connection...\n');
  
  console.log('📋 Environment Variables:');
  console.log('  DB_HOST:', process.env.DB_HOST);
  console.log('  DB_USER:', process.env.DB_USER);
  console.log('  DB_NAME:', process.env.DB_NAME);
  console.log('  DB_PORT:', process.env.DB_PORT);
  console.log('');
  
  const result = await testConnection();
  
  console.log('\n' + '='.repeat(50));
  if (result.connected) {
    console.log('✅ ALL TESTS PASSED!');
    console.log('✅ Database is ready for development.');
    process.exit(0);
  } else {
    console.log('❌ CONNECTION FAILED');
    console.log('❌ Please fix the database connection before proceeding.');
    process.exit(1);
  }
}

runTests();