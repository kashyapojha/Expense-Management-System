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

app.get('/api/expenses/pending', authenticate, requireRole('manager'), (req, res) => {
  const expenses = db.prepare(`
    SELECT e.id, e.date, e.amount, e.category, e.remarks, e.created_at, u.name AS employee_name
    FROM expenses e
    JOIN users u ON u.id = e.user_id
    WHERE e.status = 'pending' AND u.manager_id = ?
    ORDER BY e.created_at ASC, e.id ASC
  `).all(req.user.id);
  res.json(expenses);
});

app.patch('/api/expenses/:id/decision', authenticate, requireRole('manager'), (req, res) => {
  const { decision, remarks } = req.body ?? {};
  if (decision !== 'approved' && decision !== 'rejected') {
    return res.status(400).json({ error: 'Decision must be approved or rejected' });
  }

  const managerRemarks = typeof remarks === 'string' ? remarks.trim() : '';
  if (decision === 'rejected' && !managerRemarks) {
    return res.status(400).json({ error: 'Remarks are required when rejecting' });
  }

  const expense = db.prepare(`
    SELECT e.*, u.manager_id
    FROM expenses e
    JOIN users u ON u.id = e.user_id
    WHERE e.id = ?
  `).get(req.params.id);

  if (!expense || expense.manager_id !== req.user.id) {
    return res.status(403).json({ error: "Not your team's request" });
  }

  const result = db.prepare(`
    UPDATE expenses
    SET status = ?, manager_remarks = ?, decided_by = ?, decided_at = datetime('now')
    WHERE id = ? AND status = 'pending'
  `).run(decision, managerRemarks, req.user.id, req.params.id);

  if (result.changes === 0) {
    return res.status(400).json({ error: 'Already decided' });
  }

  const updated = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  res.json(updated);
});

// Stubs so role wiring can be tested before the handlers exist.
app.post('/api/users', authenticate, requireRole('admin'), ok);
app.get('/api/insights', authenticate, requireRole('admin'), ok);

app.get('/api/admin/ping', authenticate, requireRole('admin'), ok);
app.get('/api/manager/ping', authenticate, requireRole('manager'), ok);
app.get('/api/user/ping', authenticate, requireRole('user'), ok);

app.listen(port, () => {
  console.log(`Server listening on ${port}`);
});
