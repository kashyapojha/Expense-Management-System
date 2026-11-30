import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { EXPENSE_CATEGORIES, expenseFilterPath } from './expenseFilters.js';
import { formatExpenseAudit } from './expenseAudit.js';
import PageShell from './PageShell.jsx';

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
  const [allExpenses, setAllExpenses] = useState(null);
  const [managers, setManagers] = useState([]);
  const [expenseFilters, setExpenseFilters] = useState({
    status: '',
    category: '',
    employee_id: '',
    from: '',
    to: '',
  });
  const [insights, setInsights] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  const [loadingAiSummary, setLoadingAiSummary] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [editingUserId, setEditingUserId] = useState(null);
  const [editUserForm, setEditUserForm] = useState({
    name: '',
    email: '',
    manager_id: '',
    password: '',
  });
  const [savingUserId, setSavingUserId] = useState(null);
  const [deletingUserId, setDeletingUserId] = useState(null);
  const maxCategoryTotal = insights
    ? Math.max(0, ...insights.byCategory.map((row) => Number(row.total)))
    : 0;

  async function loadAdminData() {
    const [nextUsers, nextInsights, nextManagers] = await Promise.all([
      api.get('/api/users'),
      api.get('/api/insights'),
      api.get('/api/managers'),
    ]);
    setUsers(nextUsers);
    setInsights(nextInsights);
    setManagers(nextManagers);
  }

  async function loadExpenseHistory(filters = expenseFilters) {
    const rows = await api.get(expenseFilterPath('/api/expenses/all', filters));
    setAllExpenses(rows);
  }

  async function generateAiSummary() {
    setError('');
    setAiSummary(null);
    setLoadingAiSummary(true);
    try {
      setAiSummary(await api.get('/api/insights/ai-summary'));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAiSummary(false);
    }
  }

  useEffect(() => {
    loadAdminData().catch((err) => setError(err.message));
  }, []);

  useEffect(() => {
    let active = true;
    api.get(expenseFilterPath('/api/expenses/all', expenseFilters))
      .then((rows) => {
        if (active) setAllExpenses(rows);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [expenseFilters]);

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

  function startEditingUser(user) {
    setError('');
    setEditingUserId(user.id);
    setEditUserForm({
      name: user.name,
      email: user.email,
      manager_id: String(user.manager_id ?? ''),
      password: '',
    });
  }

  function updateEditUserField(event) {
    const { name: field, value } = event.target;
    setEditUserForm((current) => ({ ...current, [field]: value }));
  }

  function cancelEditingUser() {
    setEditingUserId(null);
    setEditUserForm({ name: '', email: '', manager_id: '', password: '' });
  }

  async function saveUser(user) {
    setError('');
    setSavingUserId(user.id);
    try {
      const updates = user.role === 'admin'
        ? {
          email: editUserForm.email,
          ...(editUserForm.password ? { password: editUserForm.password } : {}),
        }
        : {
          name: editUserForm.name,
          email: editUserForm.email,
          manager_id: user.role === 'user' && editUserForm.manager_id !== ''
            ? Number(editUserForm.manager_id)
            : null,
        };
      await api.patch(`/api/users/${user.id}`, updates);
      cancelEditingUser();
      await Promise.all([loadAdminData(), loadExpenseHistory()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingUserId(null);
    }
  }

  async function deleteUser(user) {
    const consequences = user.role === 'user'
      ? " This also deletes this employee's expense history."
      : ' Their assigned employees will become unassigned, and their decision links will be cleared.';
    if (!window.confirm(`Delete ${user.role} account ${user.email}?${consequences}`)) return;

    setError('');
    setDeletingUserId(user.id);
    try {
      await api.delete(`/api/users/${user.id}`);
      cancelEditingUser();
      await Promise.all([loadAdminData(), loadExpenseHistory()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingUserId(null);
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
      await Promise.all([loadAdminData(), loadExpenseHistory()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PageShell
      name={name}
      role={currentRole}
      eyebrow="ADMIN WORKSPACE"
      title="Organization overview"
      description="Manage your team and keep a clear view of expense activity."
      onLogout={onLogout}
    >
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}

      {insights ? (
        <>
          <section className="stats-grid" aria-label="Expense insights">
            <div className="stat-card stat-card--primary">
              <p className="stat-label">Today's requests</p>
              <p className="stat-value">{insights.todayCount}</p>
              <p className="stat-footnote">Created today (IST)</p>
            </div>
            <div className="stat-card">
              <p className="stat-label">Total amount</p>
              <p className="stat-value">₹{Number(insights.totalAmount).toFixed(2)}</p>
              <p className="stat-footnote">Across all expense requests</p>
            </div>
            <div className="stat-card">
              <p className="stat-label">Pending review</p>
              <p className="stat-value">{insights.pendingCount}</p>
              <p className="stat-footnote">Awaiting a manager decision</p>
            </div>
          </section>

          <section className="insights-grid">
            <div className="panel insight-table-panel">
              <h2>Expenses by category</h2>
              <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>Category</th><th>Count</th><th>Total</th></tr>
                </thead>
                <tbody>
                  {insights.byCategory.map((row) => (
                    <tr key={row.category}>
                      <td><span className="category-chip">{row.category}</span></td>
                      <td>{row.count}</td>
                      <td>₹{Number(row.total).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
            <div className="panel insight-table-panel">
              <h2>Expenses by status</h2>
              <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>Status</th><th>Count</th><th>Total</th></tr>
                </thead>
                <tbody>
                  {insights.byStatus.map((row) => (
                    <tr key={row.status}>
                      <td><span className={`status-pill status-${row.status}`}>{row.status}</span></td>
                      <td>{row.count}</td>
                      <td>₹{Number(row.total).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </section>

          <section className="panel chart-panel">
            <h2>Amount by category</h2>
            <svg
              className="chart-svg"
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

      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>AI summary</h2>
            <p>Generate a short summary of spending and requests to review.</p>
          </div>
          <button
            className="button button-primary"
            type="button"
            onClick={generateAiSummary}
            disabled={loadingAiSummary}
          >
            {loadingAiSummary ? 'Generating...' : 'Generate summary'}
          </button>
        </div>
        {loadingAiSummary ? <p role="status">Generating AI summary...</p> : null}
        {aiSummary ? (
          <>
            <p style={{ whiteSpace: 'pre-wrap' }}>{aiSummary.summary}</p>
            <h3>Flagged requests</h3>
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr><th>ID</th><th>Amount</th><th>Category</th><th>Reason</th></tr>
                </thead>
                <tbody>
                  {aiSummary.facts.flaggedRequests.length > 0 ? (
                    aiSummary.facts.flaggedRequests.map((expense) => (
                      <tr key={expense.id}>
                        <td>{expense.id}</td>
                        <td>₹{Number(expense.amount).toFixed(2)}</td>
                        <td>{expense.category}</td>
                        <td>{expense.reason}</td>
                      </tr>
                    ))
                  ) : (
                    <tr><td colSpan="4">No flagged requests found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <small>AI-generated. Check the numbers against the tables above.</small>
          </>
        ) : null}
      </section>

      <section className="panel admin-create-panel">
        <div className="section-heading">
          <div>
            <h2>Create a team member</h2>
            <p>Add an employee or manager to your organization.</p>
          </div>
        </div>
        <form className="form-grid" onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="name">Name</label>
            <input id="name" name="name" value={form.name} onChange={updateField} required />
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              name="email"
              type="email"
              value={form.email}
              onChange={updateField}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              name="password"
              type="password"
              minLength={6}
              value={form.password}
              onChange={updateField}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="role">Role</label>
            <select id="role" name="role" value={form.role} onChange={updateField}>
              <option value="user">User</option>
              <option value="manager">Manager</option>
            </select>
          </div>
          {form.role === 'user' ? (
            <div className="field">
              <label htmlFor="manager_id">Manager</label>
              <select
                id="manager_id"
                name="manager_id"
                value={form.manager_id}
                onChange={updateField}
                required
              >
                <option value="">Select a manager</option>
                {managers.map((manager) => (
                  <option key={manager.id} value={manager.id}>{manager.name}</option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={submitting}>
              {submitting ? 'Creating...' : 'Create user'}
            </button>
          </div>
        </form>
      </section>

      {users ? (
        <section className="table-panel">
          <div className="table-heading">
            <div>
              <h2>Team members</h2>
              <p>Manage account details and employee/manager assignments.</p>
            </div>
            <span className="table-count">{users.length}</span>
          </div>
          <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Manager</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>
                  {editingUserId === user.id && user.role !== 'admin' ? (
                    <input
                      aria-label={`Name for ${user.name}`}
                      name="name"
                      value={editUserForm.name}
                      onChange={updateEditUserField}
                    />
                  ) : user.name}
                </td>
                <td>
                  {editingUserId === user.id ? (
                    <>
                      <input
                        aria-label={`Email for ${user.name}`}
                        name="email"
                        type="email"
                        value={editUserForm.email}
                        onChange={updateEditUserField}
                      />
                      {user.role === 'admin' ? (
                        <input
                          aria-label={`New password for ${user.name}`}
                          name="password"
                          type="password"
                          minLength={6}
                          placeholder="New password (optional)"
                          value={editUserForm.password}
                          onChange={updateEditUserField}
                        />
                      ) : null}
                    </>
                  ) : user.email}
                </td>
                <td><span className={`status-pill role-${user.role}`}>{user.role}</span></td>
                <td>
                  {editingUserId === user.id && user.role === 'user' ? (
                    <select
                      className="manager-select"
                      aria-label={`Manager for ${user.name}`}
                      name="manager_id"
                      value={editUserForm.manager_id}
                      onChange={updateEditUserField}
                    >
                      <option value="">Unassigned</option>
                      {managers.map((manager) => (
                        <option key={manager.id} value={String(manager.id)}>{manager.name}</option>
                      ))}
                    </select>
                  ) : user.manager_name ?? '—'}
                </td>
                <td>
                  <div className="action-group">
                    {editingUserId === user.id ? (
                      <>
                        <button
                          className="button button-primary"
                          type="button"
                          disabled={savingUserId !== null || deletingUserId !== null}
                          onClick={() => saveUser(user)}
                        >
                          {savingUserId === user.id ? 'Saving...' : 'Save'}
                        </button>
                        <button
                          className="button button-secondary"
                          type="button"
                          disabled={savingUserId !== null || deletingUserId !== null}
                          onClick={cancelEditingUser}
                        >
                          Cancel
                        </button>
                      </>
                    ) : (
                      <button
                        className="button button-quiet"
                        type="button"
                        disabled={editingUserId !== null || deletingUserId !== null}
                        onClick={() => startEditingUser(user)}
                      >
                        Edit
                      </button>
                    )}
                    {user.role !== 'admin' ? (
                      <button
                        className="button button-danger"
                        type="button"
                        disabled={editingUserId !== null || savingUserId !== null || deletingUserId !== null}
                        onClick={() => deleteUser(user)}
                      >
                        {deletingUserId === user.id ? 'Deleting...' : 'Delete'}
                      </button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
          </div>
        </section>
      ) : null}
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>All expenses</h2>
            <p>Review expense history and decision details across the organization.</p>
          </div>
        </div>
        <div className="filter-panel">
          <div className="filter-grid">
            <div className="field">
              <label htmlFor="all-expenses-status">Status</label>
              <select
                id="all-expenses-status"
                value={expenseFilters.status}
                onChange={(event) => setExpenseFilters((current) => ({ ...current, status: event.target.value }))}
              >
                <option value="">All statuses</option>
                <option value="pending">Pending</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="all-expenses-category">Category</label>
              <select
                id="all-expenses-category"
                value={expenseFilters.category}
                onChange={(event) => setExpenseFilters((current) => ({ ...current, category: event.target.value }))}
              >
                <option value="">All categories</option>
                {EXPENSE_CATEGORIES.map((category) => (
                  <option key={category} value={category}>{category}</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="all-expenses-employee">Employee</label>
              <select
                id="all-expenses-employee"
                value={expenseFilters.employee_id}
                onChange={(event) => setExpenseFilters((current) => ({ ...current, employee_id: event.target.value }))}
              >
                <option value="">All employees</option>
                {(users ?? []).filter((user) => user.role === 'user').map((user) => (
                  <option key={user.id} value={user.id}>{user.name} ({user.email})</option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="all-expenses-from">From date</label>
              <input
                id="all-expenses-from"
                type="date"
                value={expenseFilters.from}
                onChange={(event) => setExpenseFilters((current) => ({ ...current, from: event.target.value }))}
              />
            </div>
            <div className="field">
              <label htmlFor="all-expenses-to">To date</label>
              <input
                id="all-expenses-to"
                type="date"
                value={expenseFilters.to}
                onChange={(event) => setExpenseFilters((current) => ({ ...current, to: event.target.value }))}
              />
            </div>
            <button
              className="button button-secondary"
              type="button"
              onClick={() => setExpenseFilters({
                status: '',
                category: '',
                employee_id: '',
                from: '',
                to: '',
              })}
            >
              Clear
            </button>
          </div>
        </div>
        {allExpenses?.length ? (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Employee</th>
                  <th>Amount (Rs)</th>
                  <th>Category</th>
                  <th>Remarks</th>
                  <th>Status</th>
                  <th>Manager remarks</th>
                  <th>Audit</th>
                </tr>
              </thead>
              <tbody>
                {allExpenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{expense.date}</td>
                    <td>{expense.employee_name}<br />{expense.employee_email}</td>
                    <td>Rs {Number(expense.amount).toFixed(2)}</td>
                    <td>{expense.category}</td>
                    <td>{expense.remarks}</td>
                    <td><span className={`status-pill status-${expense.status}`}>{expense.status}</span></td>
                    <td>{expense.manager_remarks || '—'}</td>
                    <td>{formatExpenseAudit(expense)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : allExpenses ? (
          <p>No expenses found</p>
        ) : null}
      </section>
    </PageShell>
  );
}
