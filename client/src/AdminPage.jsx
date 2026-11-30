import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';

const emptyForm = {
  name: '',
  email: '',
  password: '',
  role: 'user',
  manager_id: '',
};

export default function AdminPage() {
  const { name, role: currentRole, logout } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [users, setUsers] = useState(null);
  const [managers, setManagers] = useState([]);
  const [insights, setInsights] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reassigningId, setReassigningId] = useState(null);
  const maxCategoryTotal = insights
    ? Math.max(0, ...insights.byCategory.map((row) => Number(row.total)))
    : 0;

  async function loadAdminData() {
    const [nextUsers, nextInsights] = await Promise.all([
      api.get('/api/users'),
      api.get('/api/insights'),
    ]);
    setUsers(nextUsers);
    setInsights(nextInsights);
  }

  async function loadUsers() {
    setUsers(await api.get('/api/users'));
  }

  useEffect(() => {
    Promise.all([loadAdminData(), api.get('/api/managers')])
      .then(([, nextManagers]) => setManagers(nextManagers))
      .catch((err) => setError(err.message));
  }, []);

  function onLogout() {
    logout();
    navigate('/login');
  }

  function updateField(event) {
    const { name: field, value } = event.target;
    setForm((current) => ({
      ...current,
      [field]: value,
      ...(field === 'role' && value === 'manager' ? { manager_id: '' } : {}),
    }));
  }

  async function reassignManager(userId, managerId) {
    setError('');
    setReassigningId(userId);
    try {
      await api.patch(`/api/users/${userId}/manager`, { manager_id: Number(managerId) });
      await loadUsers();
    } catch (err) {
      setError(err.message);
    } finally {
      setReassigningId(null);
    }
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/api/users', {
        ...form,
        manager_id: form.role === 'user' ? Number(form.manager_id) : null,
      });
      setForm(emptyForm);
      await loadAdminData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <h1>Welcome, {name} ({currentRole})</h1>
      <button type="button" onClick={onLogout}>Logout</button>
      {error ? <p>{error}</p> : null}

      {insights ? (
        <>
          <section>
            <div>
              <h2>Today's requests</h2>
              <p>{insights.todayCount}</p>
            </div>
            <div>
              <h2>Total amount</h2>
              <p>₹{Number(insights.totalAmount).toFixed(2)}</p>
            </div>
            <div>
              <h2>Pending</h2>
              <p>{insights.pendingCount}</p>
            </div>
          </section>

          <section>
            <div>
              <h2>Expenses by category</h2>
              <table>
                <thead>
                  <tr><th>Category</th><th>Count</th><th>Total</th></tr>
                </thead>
                <tbody>
                  {insights.byCategory.map((row) => (
                    <tr key={row.category}>
                      <td>{row.category}</td>
                      <td>{row.count}</td>
                      <td>₹{Number(row.total).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h2>Expenses by status</h2>
              <table>
                <thead>
                  <tr><th>Status</th><th>Count</th><th>Total</th></tr>
                </thead>
                <tbody>
                  {insights.byStatus.map((row) => (
                    <tr key={row.status}>
                      <td>{row.status}</td>
                      <td>{row.count}</td>
                      <td>₹{Number(row.total).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section>
            <h2>Amount by category</h2>
            <svg
              role="img"
              aria-labelledby="category-chart-title category-chart-description"
              viewBox="0 0 720 280"
            >
              <title id="category-chart-title">Total expense amount by category</title>
              <desc id="category-chart-description">Horizontal bars show the category totals listed in the category table.</desc>
              <text x="20" y="130" textAnchor="middle" transform="rotate(-90 20 130)">Category</text>
              <line x1="155" y1="225" x2="510" y2="225" stroke="currentColor" />
              {insights.byCategory.map((row, index) => {
                const total = Number(row.total);
                const width = maxCategoryTotal === 0 ? 0 : (total / maxCategoryTotal) * 350;
                const y = 24 + index * 38;
                return (
                  <g key={row.category}>
                    <text x="145" y={y + 15} textAnchor="end">{row.category}</text>
                    <rect x="155" y={y} width={width} height="20" fill="currentColor" />
                    <text x={160 + width} y={y + 15}>₹{total.toFixed(2)}</text>
                  </g>
                );
              })}
              <text x="155" y="245">₹0.00</text>
              <text x="505" y="245" textAnchor="end">₹{maxCategoryTotal.toFixed(2)}</text>
              <text x="332" y="272" textAnchor="middle">Total amount (₹)</text>
            </svg>
          </section>
        </>
      ) : null}

      <h2>Create user</h2>
      <form onSubmit={onSubmit}>
        <label htmlFor="name">Name</label>
        <input id="name" name="name" value={form.name} onChange={updateField} />
        <label htmlFor="email">Email</label>
        <input
          id="email"
          name="email"
          type="email"
          value={form.email}
          onChange={updateField}
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          name="password"
          type="password"
          value={form.password}
          onChange={updateField}
        />
        <label htmlFor="role">Role</label>
        <select id="role" name="role" value={form.role} onChange={updateField}>
          <option value="user">User</option>
          <option value="manager">Manager</option>
        </select>
        {form.role === 'user' ? (
          <>
            <label htmlFor="manager_id">Manager</label>
            <select
              id="manager_id"
              name="manager_id"
              value={form.manager_id}
              onChange={updateField}
            >
              <option value="">Select a manager</option>
              {managers.map((manager) => (
                <option key={manager.id} value={manager.id}>{manager.name}</option>
              ))}
            </select>
          </>
        ) : null}
        <button type="submit" disabled={submitting}>
          {submitting ? 'Creating...' : 'Create user'}
        </button>
      </form>

      <h2>Users</h2>
      {users ? (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Manager name</th>
              <th>Manager assignment</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.name}</td>
                <td>{user.email}</td>
                <td>{user.role}</td>
                <td>{user.manager_name ?? ''}</td>
                <td>
                  {user.role === 'user' ? (
                    <select
                      aria-label={`Manager for ${user.name}`}
                      value={String(user.manager_id ?? '')}
                      disabled={reassigningId !== null}
                      onChange={(event) => reassignManager(user.id, event.target.value)}
                    >
                      {managers.map((manager) => (
                        <option key={manager.id} value={String(manager.id)}>{manager.name}</option>
                      ))}
                    </select>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </main>
  );
}
