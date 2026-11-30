import path from 'path';
import { fileURLToPath } from 'url';
import { existsSync } from 'fs';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from './db.js';
import { authenticate, requireRole } from './middleware/auth.js';
import {
  EXPENSE_CATEGORIES,
  isValidDateString,
  validateExpense,
  validateExpenseFilters,
} from './validation.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// npm scripts run with cwd = server/, while .env lives at the repo root.
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

const app = express();
const port = process.env.PORT || 4000;
const AI_SUMMARY_COOLDOWN_MS = 10_000;
let lastAiSummaryRequestAt = 0;

app.use(cors({ origin: 'http://localhost:5173' }));
app.use(express.json());

function ok(_req, res) {
  res.json({ ok: true });
}

app.get('/api/health', ok);

app.post('/api/register', (req, res) => {
  const { name, email: submittedEmail, password } = req.body ?? {};
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = typeof submittedEmail === 'string' ? submittedEmail.trim() : '';

  if (!normalizedName) {
    return res.status(400).json({ error: 'Name is required' });
  }
  if (!normalizedEmail) {
    return res.status(400).json({ error: 'Email is required' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  if (db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(normalizedEmail)) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, manager_id)
    VALUES (?, ?, ?, 'user', NULL)
  `).run(normalizedName, normalizedEmail, passwordHash);

  res.status(201).json({
    id: result.lastInsertRowid,
    name: normalizedName,
    email: normalizedEmail,
    role: 'user',
    manager_id: null,
  });
});

app.post('/api/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = db.prepare(
    `SELECT u.id, u.name, u.password_hash, u.role, u.manager_id, m.name AS manager_name
     FROM users u
     LEFT JOIN users m ON m.id = u.manager_id
     WHERE lower(u.email) = lower(?)`
  ).get(String(email).trim());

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
  res.json({
    token,
    name: user.name,
    role: user.role,
    manager_id: user.manager_id,
    manager_name: user.manager_name,
  });
});

app.post('/api/expenses', authenticate, requireRole('user'), (req, res) => {
  const { date, amount, remarks, category } = req.body ?? {};
  const validationError = validateExpense({ date, amount, remarks, category });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const employee = db.prepare(
    'SELECT manager_id FROM users WHERE id = ?'
  ).get(req.user.id);
  if (!employee?.manager_id) {
    return res.status(400).json({ error: 'Ask an admin to assign a manager before submitting requests' });
  }

  const info = db.prepare(`
    INSERT INTO expenses (user_id, date, amount, category, remarks, status, created_at)
    VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'))
  `).run(req.user.id, date, amount, category, remarks.trim());

  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(expense);
});

app.get('/api/expenses/check-duplicate', authenticate, requireRole('user'), (req, res) => {
  const { date, amount: submittedAmount } = req.query;
  if (!isValidDateString(date)) {
    return res.status(400).json({ error: 'Enter a valid date' });
  }
  if (
    typeof submittedAmount !== 'string'
    || submittedAmount.trim() === ''
    || !Number.isFinite(Number(submittedAmount))
  ) {
    return res.status(400).json({ error: 'Enter a valid amount' });
  }

  const duplicate = db.prepare(`
    SELECT 1 FROM expenses WHERE user_id = ? AND date = ? AND amount = ?
  `).get(req.user.id, date, Number(submittedAmount));
  res.json({ duplicate: Boolean(duplicate) });
});

function ownershipOrPendingError(id, userId) {
  const expense = db.prepare(
    'SELECT user_id, status FROM expenses WHERE id = ?'
  ).get(id);
  if (!expense || expense.user_id !== userId) {
    return { status: 403, error: 'Not your request' };
  }
  if (expense.status !== 'pending') {
    return { status: 400, error: 'Only pending requests can be changed' };
  }
  throw new Error('Pending expense operation changed no rows unexpectedly');
}

app.put('/api/expenses/:id', authenticate, requireRole('user'), (req, res) => {
  const { date, amount, category, remarks } = req.body ?? {};
  const validationError = validateExpense({ date, amount, category, remarks });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const result = db.prepare(`
    UPDATE expenses SET date=?, amount=?, category=?, remarks=?
    WHERE id=? AND user_id=? AND status='pending'
  `).run(date, amount, category, remarks.trim(), req.params.id, req.user.id);

  if (result.changes === 0) {
    const ownershipError = ownershipOrPendingError(req.params.id, req.user.id);
    return res.status(ownershipError.status).json({ error: ownershipError.error });
  }

  const expense = db.prepare('SELECT * FROM expenses WHERE id = ?').get(req.params.id);
  res.json(expense);
});

app.delete('/api/expenses/:id', authenticate, requireRole('user'), (req, res) => {
  const result = db.prepare(`
    DELETE FROM expenses
    WHERE id=? AND user_id=? AND status='pending'
  `).run(req.params.id, req.user.id);

  if (result.changes === 0) {
    const ownershipError = ownershipOrPendingError(req.params.id, req.user.id);
    return res.status(ownershipError.status).json({ error: ownershipError.error });
  }

  res.json({ ok: true });
});

app.get('/api/expenses/mine', authenticate, requireRole('user'), (req, res) => {
  const { status, from, to, category } = req.query;
  const validationError = validateExpenseFilters({ status, from, to, category });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const expenses = db.prepare(`
    SELECT e.id, e.date, e.amount, e.category, e.remarks, e.status,
      e.manager_remarks, e.decided_at, d.name AS decided_by_name
    FROM expenses e
    LEFT JOIN users d ON d.id = e.decided_by
    WHERE e.user_id = ?
      AND (? IS NULL OR e.status = ?)
      AND (? IS NULL OR e.date >= ?)
      AND (? IS NULL OR e.date <= ?)
      AND (? IS NULL OR e.category = ?)
    ORDER BY e.date DESC, e.id DESC
  `).all(
    req.user.id,
    status ?? null, status ?? null,
    from ?? null, from ?? null,
    to ?? null, to ?? null,
    category ?? null, category ?? null
  );
  res.json(expenses);
});

app.get('/api/expenses/all', authenticate, requireRole('admin'), (req, res) => {
  const { status, category, from, to, employee_id: employeeId } = req.query;
  const validationError = validateExpenseFilters({ status, category, from, to });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }
  if (
    employeeId !== undefined
    && (
      typeof employeeId !== 'string'
      || !/^-?\d+$/.test(employeeId)
      || !Number.isSafeInteger(Number(employeeId))
    )
  ) {
    return res.status(400).json({ error: 'employee_id must be an integer' });
  }

  const conditions = [];
  const params = [];
  if (status !== undefined) {
    conditions.push('e.status = ?');
    params.push(status);
  }
  if (category !== undefined) {
    conditions.push('e.category = ?');
    params.push(category);
  }
  if (from !== undefined) {
    conditions.push('e.date >= ?');
    params.push(from);
  }
  if (to !== undefined) {
    conditions.push('e.date <= ?');
    params.push(to);
  }
  if (employeeId !== undefined) {
    conditions.push('e.user_id = ?');
    params.push(Number(employeeId));
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const expenses = db.prepare(`
    SELECT e.id, e.date, e.amount, e.category, e.remarks, e.status,
      e.manager_remarks, e.created_at, e.decided_at,
      u.name AS employee_name, u.email AS employee_email,
      m.name AS manager_name, d.name AS decided_by_name
    FROM expenses e
    JOIN users u ON u.id = e.user_id
    LEFT JOIN users m ON m.id = u.manager_id
    LEFT JOIN users d ON d.id = e.decided_by
    ${whereClause}
    ORDER BY e.created_at DESC, e.id DESC
  `).all(...params);
  res.json(expenses);
});

app.get('/api/expenses/pending', authenticate, requireRole('manager'), (req, res) => {
  const { status, from, to, category } = req.query;
  const validationError = validateExpenseFilters({ status, from, to, category });
  if (validationError) {
    return res.status(400).json({ error: validationError });
  }

  const expenses = db.prepare(`
    SELECT e.id, e.date, e.amount, e.category, e.remarks, e.created_at, u.name AS employee_name
    FROM expenses e
    JOIN users u ON u.id = e.user_id
    WHERE e.status = 'pending' AND u.manager_id = ?
      AND (? IS NULL OR e.date >= ?)
      AND (? IS NULL OR e.date <= ?)
      AND (? IS NULL OR e.category = ?)
    ORDER BY e.created_at ASC, e.id ASC
  `).all(
    req.user.id,
    from ?? null, from ?? null,
    to ?? null, to ?? null,
    category ?? null, category ?? null
  );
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
  if (remarks !== undefined && typeof remarks !== 'string') {
    return res.status(400).json({ error: 'Remarks must be text' });
  }
  if (managerRemarks.length > 500) {
    return res.status(400).json({ error: 'Remarks must be 500 characters or fewer' });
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

app.post('/api/users', authenticate, requireRole('admin'), (req, res) => {
  const { name, email: submittedEmail, password, role, manager_id: managerId } = req.body ?? {};
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedEmail = typeof submittedEmail === 'string' ? submittedEmail.trim() : '';

  if (!normalizedName) {
    return res.status(400).json({ error: 'Name is required' });
  }
  if (!normalizedEmail) {
    return res.status(400).json({ error: 'Email is required' });
  }
  if (!password) {
    return res.status(400).json({ error: 'Password is required' });
  }
  if (role !== 'user' && role !== 'manager') {
    return res.status(400).json({ error: 'Role must be user or manager' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  if (typeof password !== 'string' || password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }
  if (db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').get(normalizedEmail)) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  let assignedManagerId = null;
  if (role === 'user') {
    const manager = db.prepare(
      "SELECT id FROM users WHERE id = ? AND role = 'manager'"
    ).get(managerId);
    if (!manager) {
      return res.status(400).json({ error: 'Select a valid manager' });
    }
    assignedManagerId = manager.id;
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (name, email, password_hash, role, manager_id)
    VALUES (?, ?, ?, ?, ?)
  `).run(normalizedName, normalizedEmail, passwordHash, role, assignedManagerId);

  res.status(201).json({
    id: result.lastInsertRowid,
    name: normalizedName,
    email: normalizedEmail,
    role,
    manager_id: assignedManagerId,
  });
});

app.patch('/api/users/:id/manager', authenticate, requireRole('admin'), (req, res) => {
  const employee = db.prepare(
    "SELECT id FROM users WHERE id = ? AND role = 'user'"
  ).get(req.params.id);
  if (!employee) {
    return res.status(400).json({ error: 'Only employees can be reassigned' });
  }

  if (req.body?.manager_id === null || req.body?.manager_id === '') {
    db.prepare('UPDATE users SET manager_id = NULL WHERE id = ?').run(employee.id);
    return res.json({
      id: employee.id,
      manager_id: null,
      manager_name: null,
    });
  }

  const manager = db.prepare(
    "SELECT id FROM users WHERE id = ? AND role = 'manager'"
  ).get(req.body?.manager_id);
  if (!manager) {
    return res.status(400).json({ error: 'Select a valid manager' });
  }

  db.prepare('UPDATE users SET manager_id = ? WHERE id = ?')
    .run(manager.id, employee.id);
  const updatedUser = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.manager_id, m.name AS manager_name
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE u.id = ?
  `).get(employee.id);
  res.json(updatedUser);
});

app.get('/api/users', authenticate, requireRole('admin'), (_req, res) => {
  const users = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.manager_id, m.name AS manager_name
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    ORDER BY u.id
  `).all();
  res.json(users);
});

app.get('/api/managers', authenticate, requireRole('admin'), (_req, res) => {
  const managers = db.prepare(`
    SELECT id, name
    FROM users
    WHERE role = 'manager'
    ORDER BY name, id
  `).all();
  res.json(managers);
});

app.patch('/api/users/:id', authenticate, requireRole('admin'), (req, res) => {
  const user = db.prepare(`
    SELECT id, role
    FROM users
    WHERE id = ?
  `).get(req.params.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  const normalizedEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }
  if (db.prepare(`
    SELECT id FROM users
    WHERE lower(email) = lower(?) AND id != ?
  `).get(normalizedEmail, user.id)) {
    return res.status(400).json({ error: 'Email already exists' });
  }

  if (user.role === 'admin') {
    const password = req.body?.password;
    if (
      password !== undefined
      && password !== ''
      && (typeof password !== 'string' || password.length < 6)
    ) {
      return res.status(400).json({ error: 'Password must be at least 6 characters' });
    }

    if (typeof password === 'string' && password.length > 0) {
      db.prepare('UPDATE users SET email = ?, password_hash = ? WHERE id = ?')
        .run(normalizedEmail, bcrypt.hashSync(password, 10), user.id);
    } else {
      db.prepare('UPDATE users SET email = ? WHERE id = ?')
        .run(normalizedEmail, user.id);
    }

    const updatedAdmin = db.prepare(`
      SELECT id, name, email, role, manager_id
      FROM users
      WHERE id = ?
    `).get(user.id);
    return res.json(updatedAdmin);
  }

  const normalizedName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  if (!normalizedName) {
    return res.status(400).json({ error: 'Name is required' });
  }

  let managerId = null;
  if (user.role === 'user' && req.body?.manager_id !== null) {
    if (!Number.isSafeInteger(req.body.manager_id) || req.body.manager_id < 1) {
      return res.status(400).json({ error: 'Select a valid manager' });
    }
    const manager = db.prepare(
      "SELECT id FROM users WHERE id = ? AND role = 'manager'"
    ).get(req.body.manager_id);
    if (!manager) {
      return res.status(400).json({ error: 'Select a valid manager' });
    }
    managerId = manager.id;
  }

  db.prepare(`
    UPDATE users
    SET name = ?, email = ?, manager_id = ?
    WHERE id = ?
  `).run(normalizedName, normalizedEmail, managerId, user.id);

  const updatedUser = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.manager_id, m.name AS manager_name
    FROM users u
    LEFT JOIN users m ON m.id = u.manager_id
    WHERE u.id = ?
  `).get(user.id);
  res.json(updatedUser);
});

app.delete('/api/users/:id', authenticate, requireRole('admin'), (req, res) => {
  const deleteUser = db.transaction((userId) => {
    const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(userId);
    if (!user) {
      return { status: 404, error: 'User not found' };
    }

    if (user.role === 'admin') {
      return { status: 409, error: 'Admin accounts cannot be deleted' };
    }

    db.prepare('DELETE FROM expenses WHERE user_id = ?').run(user.id);
    db.prepare('UPDATE expenses SET decided_by = NULL WHERE decided_by = ?').run(user.id);
    db.prepare('UPDATE users SET manager_id = NULL WHERE manager_id = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    return { status: 200 };
  });

  const result = deleteUser(req.params.id);
  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  res.json({ ok: true });
});

app.get('/api/insights', authenticate, requireRole('admin'), (_req, res) => {
  const insights = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM expenses
       WHERE date(created_at, '+5 hours', '+30 minutes')
       = date('now', '+5 hours', '+30 minutes')) AS todayCount,
      (SELECT COALESCE(SUM(amount), 0) FROM expenses) AS totalAmount,
      (SELECT COUNT(*) FROM expenses WHERE status = 'pending') AS pendingCount
  `).get();

  const categoryTotals = new Map(db.prepare(`
    SELECT category, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    GROUP BY category
  `).all().map((row) => [row.category, row]));
  const statusTotals = new Map(db.prepare(`
    SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    GROUP BY status
  `).all().map((row) => [row.status, row]));
  const byCategory = EXPENSE_CATEGORIES.map((category) => {
    const totals = categoryTotals.get(category);
    return { category, count: totals?.count ?? 0, total: totals?.total ?? 0 };
  });
  const byStatus = ['pending', 'approved', 'rejected'].map((status) => {
    const totals = statusTotals.get(status);
    return { status, count: totals?.count ?? 0, total: totals?.total ?? 0 };
  });

  res.json({ ...insights, byCategory, byStatus });
});

function computeAiSummaryFacts() {
  const statusTotals = new Map(db.prepare(`
    SELECT status, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    GROUP BY status
  `).all().map((row) => [row.status, row]));
  const categoryTotals = new Map(db.prepare(`
    SELECT category, COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
    FROM expenses
    GROUP BY category
  `).all().map((row) => [row.category, row]));

  const totalsByStatus = ['pending', 'approved', 'rejected'].map((status) => {
    const totals = statusTotals.get(status);
    return {
      status,
      count: totals?.count ?? 0,
      total: Number(Number(totals?.total ?? 0).toFixed(2)),
    };
  });
  const totalsByCategory = EXPENSE_CATEGORIES.map((category) => {
    const totals = categoryTotals.get(category);
    return {
      category,
      count: totals?.count ?? 0,
      total: Number(Number(totals?.total ?? 0).toFixed(2)),
    };
  });
  const pendingCount = totalsByStatus.find((row) => row.status === 'pending').count;
  const oldestPending = db.prepare(`
    SELECT MAX(julianday('now') - julianday(created_at)) AS age_days
    FROM expenses
    WHERE status = 'pending'
  `).get();
  const decisionCounts = new Map(db.prepare(`
    SELECT decided_by AS manager_id,
      SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_count,
      SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count
    FROM expenses
    WHERE decided_by IS NOT NULL
    GROUP BY decided_by
  `).all().map((row) => [row.manager_id, row]));
  const managers = db.prepare(`
    SELECT id FROM users WHERE role = 'manager' ORDER BY id
  `).all();
  const decisionsByManager = managers.map((manager, index) => {
    const counts = decisionCounts.get(manager.id);
    return {
      manager: `Manager ${index + 1}`,
      approvedCount: counts?.approved_count ?? 0,
      rejectedCount: counts?.rejected_count ?? 0,
    };
  });
  const expenseFlags = db.prepare(`
    SELECT e.id, e.amount, e.category, e.status,
      julianday('now') - julianday(e.created_at) AS age_days,
      category_totals.expense_count AS category_count,
      category_totals.average_amount AS category_average,
      EXISTS (
        SELECT 1
        FROM expenses duplicate
        WHERE duplicate.id != e.id
          AND duplicate.user_id = e.user_id
          AND duplicate.amount = e.amount
          AND duplicate.date = e.date
      ) AS is_duplicate
    FROM expenses e
    JOIN (
      SELECT category, COUNT(*) AS expense_count, AVG(amount) AS average_amount
      FROM expenses
      GROUP BY category
    ) category_totals ON category_totals.category = e.category
    ORDER BY e.created_at ASC, e.id ASC
  `).all();
  const flaggedRequests = [];
  for (const expense of expenseFlags) {
    const reasons = [];
    if (
      expense.category_count >= 3
      && expense.amount > 3 * expense.category_average
    ) {
      reasons.push('Amount is above 3x the category average');
    }
    if (expense.is_duplicate) {
      reasons.push('Same employee, amount, and date as another expense');
    }
    if (expense.status === 'pending' && expense.age_days > 3) {
      reasons.push('Pending for more than 3 days');
    }
    if (reasons.length > 0) {
      flaggedRequests.push({
        id: expense.id,
        amount: Number(Number(expense.amount).toFixed(2)),
        category: expense.category,
        reason: reasons.join('; '),
      });
      if (flaggedRequests.length === 10) break;
    }
  }

  return {
    totalsByStatus,
    totalsByCategory,
    pendingCount,
    oldestPendingAgeDays: oldestPending.age_days === null
      ? 0
      : Math.floor(oldestPending.age_days),
    decisionsByManager,
    flaggedRequests,
  };
}

app.get('/api/insights/ai-summary', authenticate, requireRole('admin'), async (_req, res) => {
  const apiKey = process.env.GROQ_API_KEY;
  const model = process.env.GROQ_MODEL;
  if (!apiKey || !model) {
    return res.status(503).json({ error: 'AI summary is not configured' });
  }

  const now = Date.now();
  if (now - lastAiSummaryRequestAt < AI_SUMMARY_COOLDOWN_MS) {
    return res.status(429).json({ error: 'Please wait a few seconds' });
  }
  lastAiSummaryRequestAt = now;

  const facts = computeAiSummaryFacts();
  const factsJson = JSON.stringify(facts);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  let groqStatus = null;
  let groqErrorMessage = null;
  let finishReason = null;
  let textEmpty = true;
  const logGroqFailure = () => console.error({
    groqHttpStatus: groqStatus,
    groqErrorMessage,
    finishReason,
    textEmpty,
  });

  try {
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_completion_tokens: 1500,
        reasoning_effort: 'low',
        messages: [
          {
            role: 'system',
            content: 'You write a short summary for an expense administrator. Use only the numbers provided. Do not invent figures. Use at most 6 sentences, then a short list of what to review. If data is empty, say there is nothing to summarize.',
          },
          { role: 'user', content: factsJson },
        ],
      }),
      signal: controller.signal,
    });
    groqStatus = response.status;
    const result = await response.json();
    const choice = result?.choices?.[0];
    finishReason = choice?.finish_reason ?? null;
    const summary = choice?.message?.content;
    textEmpty = typeof summary !== 'string' || !summary.trim();
    const upstreamErrorMessage = result?.error?.message;
    if (typeof upstreamErrorMessage === 'string') {
      groqErrorMessage = upstreamErrorMessage
        .split(apiKey).join('[redacted]')
        .split(factsJson).join('[redacted]');
    }

    if (!response.ok || textEmpty) {
      logGroqFailure();
      return res.status(502).json({ error: 'AI summary unavailable' });
    }
    console.log('Groq finish_reason:', finishReason);
    return res.json({ summary: summary.trim(), facts });
  } catch {
    logGroqFailure();
    return res.status(502).json({ error: 'AI summary unavailable' });
  } finally {
    clearTimeout(timeout);
  }
});

app.get('/api/admin/ping', authenticate, requireRole('admin'), ok);
app.get('/api/manager/ping', authenticate, requireRole('manager'), ok);
app.get('/api/user/ping', authenticate, requireRole('user'), ok);

const clientDistPath = path.join(__dirname, '..', '..', 'client', 'dist');
if (existsSync(clientDistPath)) {
  app.use(express.static(clientDistPath));
  app.get(/^\/(?!api(?:\/|$)).*/, (_req, res, next) => {
    res.sendFile(path.join(clientDistPath, 'index.html'), (err) => {
      if (err) next(err);
    });
  });
}

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err, _req, res, _next) => {
  if (res.headersSent) return;
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON request body' });
  }
  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
});

app.listen(port, () => {
  console.log(`Server listening on ${port}`);
});
