const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: '../.env.production' });

const backupDir = path.join(__dirname, '../backups');
const date = new Date().toISOString().split('T')[0];
const backupFile = path.join(backupDir, `hu_fotmob_backup_${date}.sql`);

// Create backups directory if it doesn't exist
if (!fs.existsSync(backupDir)) {
  fs.mkdirSync(backupDir, { recursive: true });
}

const command = `mysqldump -u ${process.env.DB_USER} -p${process.env.DB_PASSWORD} ${process.env.DB_NAME} > ${backupFile}`;

console.log('Starting database backup...');

exec(command, (error, stdout, stderr) => {
  if (error) {
    console.error('Backup failed:', error);
    process.exit(1);
  }
  
  if (stderr) {
    console.warn('Backup warnings:', stderr);
  }
  
  console.log('✅ Database backup completed successfully!');
  console.log(`📁 Backup saved to: ${backupFile}`);
  
  // Keep only last 7 days of backups
  const files = fs.readdirSync(backupDir)
    .filter(file => file.endsWith('.sql'))
    .map(file => ({
      name: file,
      path: path.join(backupDir, file),
      time: fs.statSync(path.join(backupDir, file)).mtime.getTime()
    }))
    .sort((a, b) => b.time - a.time);
  
  if (files.length > 7) {
    files.slice(7).forEach(file => {
      fs.unlinkSync(file.path);
      console.log(`🗑️  Deleted old backup: ${file.name}`);
    });
  }
});