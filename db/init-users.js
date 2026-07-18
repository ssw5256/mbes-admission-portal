// Run with: node db/init-users.js
// Creates default admin and clerk accounts in PostgreSQL
// Safe to re-run: it will not duplicate users

require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('./connection');

async function initializeUsers() {
  try {
    // Create admin user
    const adminUsername = process.env.ADMIN_DEFAULT_USERNAME || 'admin';
    const adminPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'ChangeMe123!';
    const adminName = process.env.ADMIN_DEFAULT_NAME || 'Administrator';
    
    const adminCheck = await pool.query(
      'SELECT id FROM users WHERE username = $1',
      [adminUsername]
    );
    
    if (adminCheck.rows.length === 0) {
      const adminHash = bcrypt.hashSync(adminPassword, 10);
      await pool.query(
        'INSERT INTO users (username, password_hash, role, full_name, active) VALUES ($1, $2, $3, $4, $5)',
        [adminUsername, adminHash, 'admin', adminName, true]
      );
      console.log(`✅ Created admin account: ${adminUsername}`);
    } else {
      console.log(`⏭️  Admin account "${adminUsername}" already exists, skipping.`);
    }

    // Create clerk user
    const clerkUsername = process.env.CLERK_DEFAULT_USERNAME || 'clerk1';
    const clerkPassword = process.env.CLERK_DEFAULT_PASSWORD || 'ChangeMe123!';
    const clerkName = process.env.CLERK_DEFAULT_NAME || 'Clerk';
    
    const clerkCheck = await pool.query(
      'SELECT id FROM users WHERE username = $1',
      [clerkUsername]
    );
    
    if (clerkCheck.rows.length === 0) {
      const clerkHash = bcrypt.hashSync(clerkPassword, 10);
      await pool.query(
        'INSERT INTO users (username, password_hash, role, full_name, active) VALUES ($1, $2, $3, $4, $5)',
        [clerkUsername, clerkHash, 'clerk', clerkName, true]
      );
      console.log(`✅ Created clerk account: ${clerkUsername}`);
    } else {
      console.log(`⏭️  Clerk account "${clerkUsername}" already exists, skipping.`);
    }

    console.log('\n✅ User initialization complete!');
    await pool.end();
    
  } catch (err) {
    console.error('❌ Error initializing users:', err);
    process.exit(1);
  }
}

initializeUsers();
