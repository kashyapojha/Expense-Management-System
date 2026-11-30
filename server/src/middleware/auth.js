import jwt from 'jsonwebtoken';
import db from '../db.js';

export function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) {
    return res.status(401).json({ error: 'Not logged in' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'Not logged in' });
  }

  if (!payload || typeof payload !== 'object' || !Number.isInteger(payload.id)) {
    return res.status(401).json({ error: 'Not logged in' });
  }

  const user = db.prepare('SELECT id, role FROM users WHERE id = ?').get(payload.id);
  if (!user || user.role !== payload.role) {
    return res.status(401).json({ error: 'Not logged in' });
  }

  req.user = { id: user.id, role: user.role };
  next();
}

export function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}
