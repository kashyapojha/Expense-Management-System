import bcrypt from 'bcryptjs';
import db from './db.js';

const passwordHash = bcrypt.hashSync('password123', 10);

const insertUser = db.prepare(`
  INSERT INTO users (name, email, password_hash, role, manager_id)
  VALUES (@name, @email, @password_hash, @role, @manager_id)
  ON CONFLICT(email) DO NOTHING
`);

function ensureUser({ name, email, role, managerId = null }) {
  insertUser.run({
    name,
    email,
    password_hash: passwordHash,
    role,
    manager_id: managerId,
  });
  return db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
}

ensureUser({ name: 'Admin', email: 'admin@demo.com', role: 'admin' });
const managerId = ensureUser({ name: 'Manager', email: 'manager@demo.com', role: 'manager' });
const manager2Id = ensureUser({ name: 'Manager 2', email: 'manager2@demo.com', role: 'manager' });
ensureUser({ name: 'User', email: 'user@demo.com', role: 'user', managerId });
ensureUser({ name: 'User 2', email: 'user2@demo.com', role: 'user', managerId: manager2Id });

// A previous insert may have stored the user before the manager existed.
db.prepare(`
  UPDATE users
  SET manager_id = ?
  WHERE email = 'user@demo.com' AND manager_id IS NULL
`).run(managerId);

db.prepare(`
  UPDATE users
  SET manager_id = ?
  WHERE email = 'user2@demo.com'
`).run(manager2Id);

console.log('Seeded admin@demo.com, manager@demo.com, manager2@demo.com, user@demo.com, user2@demo.com');