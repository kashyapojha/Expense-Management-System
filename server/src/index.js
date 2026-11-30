import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from './db.js';
import { authenticate, requireRole } from './middleware/auth.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// npm scripts run with cwd = server/, while .env lives at the repo root.
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const app = express();
const port = process.env.PORT || 4000;

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

function ok(_req, res) {
  res.json({ ok: true });
}

app.get('/api/health', ok);

app.post('/api/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = db.prepare(
    'SELECT id, name, password_hash, role FROM users WHERE email = ?'
  ).get(email);

  let passwordOk = false;
  if (user) {
    try {
      passwordOk = bcrypt.compareSync(password, user.password_hash);
    } catch {
      passwordOk = false;
    }
  }
  if (!passwordOk) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
  res.json({ token, name: user.name, role: user.role });
});

function missing(value) {
  return value === undefined || value === null || value === '';
}

app.post('/api/expenses', authenticate, requireRole('user'), (req, res) => {
  const { date, amount, remarks } = req.body ?? {};
  if (missing(date) || missing(amount) || missing(remarks)) {
    return res.status(400).json({ error: 'Date, amount and remarks are required' });
  }

  // category is NOT NULL and is not collected until later validation.
  const info = db.prepare(`
    INSERT INTO expenses (user_id, date, amount, category, remarks, status, created_at)
    VALUES (?, ?, ?, '', ?, 'pending', datetime('now'))
  `).run(req.user.id, date, amount, remarks);

  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(expense);
});

app.get('/api/expenses/mine', authenticate, requireRole('user'), (req, res) => {
  const expenses = db.prepare(`
    SELECT id, date, amount, category, remarks, status, manager_remarks, decided_at
    FROM expenses
    WHERE user_id = ?
    ORDER BY date DESC, id DESC
  `).all(req.user.id);
  res.json(expenses);
});

// Stubs so role wiring can be tested before the handlers exist.
app.get('/api/expenses/pending', authenticate, requireRole('manager'), ok);
app.patch('/api/expenses/:id/decision', authenticate, requireRole('manager'), ok);
app.post('/api/users', authenticate, requireRole('admin'), ok);
app.get('/api/insights', authenticate, requireRole('admin'), ok);

app.get('/api/admin/ping', authenticate, requireRole('admin'), ok);
app.get('/api/manager/ping', authenticate, requireRole('manager'), ok);
app.get('/api/user/ping', authenticate, requireRole('user'), ok);

app.listen(port, () => {
  console.log(`Server listening on ${port}`);
});
