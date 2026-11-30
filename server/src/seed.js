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

function seedBaseUsers() {
  const adminId = ensureUser({ name: 'Admin', email: 'admin@demo.com', role: 'admin' });
  const managerId = ensureUser({ name: 'Manager', email: 'manager@demo.com', role: 'manager' });
  const manager2Id = ensureUser({ name: 'Manager 2', email: 'manager2@demo.com', role: 'manager' });
  const userId = ensureUser({ name: 'User', email: 'user@demo.com', role: 'user', managerId });
  const user2Id = ensureUser({ name: 'User 2', email: 'user2@demo.com', role: 'user', managerId: manager2Id });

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

  return { adminId, managerId, manager2Id, userId, user2Id };
}

function seedStandardExpenses({ userId, user2Id }) {
  const seedExpense = db.prepare(`
    INSERT INTO expenses (user_id, date, amount, category, remarks, status, created_at)
    SELECT ?, date('now', ?), ?, ?, ?, 'pending', datetime('now', ?)
    WHERE NOT EXISTS (
      SELECT 1 FROM expenses WHERE user_id = ? AND remarks = ?
    )
  `);
  [
    [userId, -3, 24.5, 'Travel', 'Demo local transport'],
    [userId, -1, 18.75, 'Food', 'Demo team lunch'],
    [user2Id, -2, 95, 'Accommodation', 'Demo hotel stay'],
  ].forEach(([expenseUserId, daysAgo, amount, category, remarks]) => {
    const dateOffset = `${daysAgo} days`;
    seedExpense.run(
      expenseUserId, dateOffset, amount, category, remarks, dateOffset, expenseUserId, remarks
    );
  });
}

function runStandardSeed() {
  const users = seedBaseUsers();
  seedStandardExpenses(users);
  console.log('Seeded demo accounts and categorized sample expenses.');
}

function runDemoSeed() {
  console.warn('WARNING: --demo deletes all users and expenses before rebuilding demo data.');
  db.transaction(() => {
    db.prepare('DELETE FROM expenses').run();
    db.prepare('UPDATE users SET manager_id = NULL').run();
    db.prepare('DELETE FROM users').run();

    const users = seedBaseUsers();
    const user3Id = ensureUser({
      name: 'Nina', email: 'user3@demo.com', role: 'user', managerId: users.managerId,
    });
    const user4Id = ensureUser({
      name: 'Dev', email: 'user4@demo.com', role: 'user', managerId: users.manager2Id,
    });
    const user5Id = ensureUser({
      name: 'Kavya', email: 'user5@demo.com', role: 'user', managerId: users.managerId,
    });

    const expenses = [
      [users.userId, 0, 250, 'Travel', 'Demo: local cab', 'pending'],
      [user3Id, -1, 160, 'Food', 'Demo: team lunch', 'pending'],
      [user5Id, -2, 80, 'Office', 'Demo: stationery', 'pending'],
      [user3Id, -3, 120, 'Other', 'Demo: parking fees', 'pending'],
      [users.user2Id, -1, 750, 'Accommodation', 'Demo: hotel stay', 'pending'],
      [user4Id, -2, 90, 'Food', 'Demo: client refreshments', 'pending'],
      [users.user2Id, -4, 140, 'Travel', 'Demo: train fare', 'pending'],
      [users.userId, -5, 325, 'Food', 'Demo: dinner with client', 'approved'],
      [users.user2Id, -6, 1200, 'Accommodation', 'Demo: conference hotel', 'rejected'],
      [user3Id, -7, 45, 'Office', 'Demo: printer supplies', 'approved'],
      [user4Id, -8, 210, 'Food', 'Demo: working lunch', 'approved'],
      [user5Id, -9, 60, 'Other', 'Demo: toll charges', 'rejected'],
      [users.user2Id, -10, 180, 'Travel', 'Demo: airport transfer', 'approved'],
      [user4Id, -11, 125, 'Office', 'Demo: cables and adapters', 'rejected'],
      [user3Id, -12, 680, 'Accommodation', 'Demo: overnight stay', 'rejected'],
      [user5Id, -13, 135, 'Food', 'Demo: team breakfast', 'approved'],
      [users.user2Id, -14, 320, 'Office', 'Demo: monitor stand', 'approved'],
      [user4Id, -15, 95, 'Travel', 'Demo: parking and tolls', 'rejected'],
      [user5Id, -16, 890, 'Accommodation', 'Demo: customer site visit', 'approved'],
      [user3Id, -17, 40, 'Other', 'Demo: baggage fee', 'approved'],
    ];
    const insertExpense = db.prepare(`
      INSERT INTO expenses (
        user_id, date, amount, category, remarks, status,
        manager_remarks, decided_by, decided_at, created_at
      )
      VALUES (?, date('now', ?), ?, ?, ?, ?, ?, ?, datetime('now', ?), datetime('now', ?))
    `);

    expenses.forEach(([userId, daysAgo, amount, category, remarks, status]) => {
      const dateOffset = `${daysAgo} days`;
      const isPending = status === 'pending';
      const employeeManagerId = userId === users.userId || userId === user3Id || userId === user5Id
        ? users.managerId
        : users.manager2Id;
      insertExpense.run(
        userId,
        dateOffset,
        amount,
        category,
        remarks,
        status,
        isPending ? null : `Demo ${status}: reviewed by manager`,
        isPending ? null : employeeManagerId,
        isPending ? null : dateOffset,
        dateOffset
      );
    });
  })();
  console.log('Seeded 8 demo accounts and 20 categorized expenses.');
}

if (process.argv.includes('--demo')) {
  runDemoSeed();
} else {
  runStandardSeed();
}
