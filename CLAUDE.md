# Expense Management System

Finish one feature before starting the next. Do not add features that were not asked for.
Keep code simple and readable. Minimal styling: plain tables and forms.
Explain any non-obvious choice in one line.
The server enforces roles and ownership; the client only guides.
Never take the user id from the request body, query, or params. Always use `req.user.id`.
`JWT_SECRET` lives in `.env` and is never committed.

## Stack

React (Vite) + React Router frontend, Node.js + Express backend, SQLite via better-sqlite3, JWT auth, bcryptjs for password hashes.
Roles: admin, manager, user.

## Data model

- users(id, name, email UNIQUE, password_hash, role CHECK in admin/manager/user, manager_id nullable FK to users.id)
- expenses(id, user_id FK, date, amount, category, remarks, status CHECK in pending/approved/rejected default 'pending', manager_remarks, decided_by, decided_at, created_at)

## Endpoints

- POST /api/login
- POST /api/expenses
- GET /api/expenses/mine
- GET /api/expenses/pending
- PATCH /api/expenses/:id/decision
- POST /api/users
- GET /api/insights