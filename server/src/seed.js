import bcrypt from 'bcryptjs';
import db from './db.js';

const passwordHash = bcrypt.hashSync('password123', 10);
const resetRequested = process.argv.includes('--reset');

function seedMinimalData() {
  const insertUser = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, manager_id)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(email) DO UPDATE SET
      name = excluded.name,
      password_hash = excluded.password_hash,
      role = excluded.role,
      manager_id = excluded.manager_id
  `);

  insertUser.run('Manager', 'manager@demo.com', passwordHash, 'manager', null);
  const managerId = db.prepare(
    'SELECT id FROM users WHERE email = ?'
  ).get('manager@demo.com').id;

  insertUser.run('Admin', 'admin@demo.com', passwordHash, 'admin', null);
  insertUser.run('User', 'user@demo.com', passwordHash, 'user', managerId);
}

if (resetRequested) {
  console.warn('WARNING: This wipes all expenses and users from the database.');
  db.transaction(() => {
    db.prepare('DELETE FROM expenses').run();
    db.prepare('UPDATE users SET manager_id = NULL').run();
    db.prepare('DELETE FROM users').run();
    seedMinimalData();
  })();
  console.log('Reset complete: seeded admin, manager, and user accounts only.');
} else {
  seedMinimalData();
  console.log('Seeded only the admin, manager, and user demo accounts.');
}
