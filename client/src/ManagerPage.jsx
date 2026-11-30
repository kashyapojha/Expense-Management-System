import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { EXPENSE_CATEGORIES, expenseFilterPath } from './expenseFilters.js';
import PageShell from './PageShell.jsx';

export default function ManagerPage() {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState(null);
  const [filters, setFilters] = useState({ from: '', to: '', category: '' });
  const [remarks, setRemarks] = useState({});
  const [error, setError] = useState('');
  const [inFlightId, setInFlightId] = useState(null);

  async function loadExpenses(activeFilters = filters) {
    const rows = await api.get(expenseFilterPath('/api/expenses/pending', activeFilters));
    setExpenses(rows);
  }

  useEffect(() => {
    loadExpenses(filters).catch((err) => setError(err.message));
  }, [filters]);

  function onLogout() {
    logout();
    navigate('/login');
  }

  async function decide(id, decision) {
    setError('');
    setInFlightId(id);
    try {
      await api.patch(`/api/expenses/${id}/decision`, {
        decision,
        remarks: remarks[id] ?? '',
      });
      await loadExpenses(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setInFlightId(null);
    }
  }

  return (
    <PageShell
      name={name}
      role={role}
      eyebrow="MANAGER WORKSPACE"
      title="Team requests"
      description="Review pending expenses submitted by employees assigned to you."
      onLogout={onLogout}
    >
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <section className="filter-panel">
        <p className="filter-heading">Filter pending requests</p>
        <div className="filter-grid filter-grid--manager">
          <div className="field">
            <label htmlFor="filter-from">From date</label>
            <input
              id="filter-from"
              type="date"
              value={filters.from}
              onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="filter-to">To date</label>
            <input
              id="filter-to"
              type="date"
              value={filters.to}
              onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))}
            />
          </div>
          <div className="field">
            <label htmlFor="filter-category">Category</label>
            <select
              id="filter-category"
              value={filters.category}
              onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}
            >
              <option value="">All categories</option>
              {EXPENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </div>
          <button
            className="button button-secondary"
            type="button"
            onClick={() => setFilters({ from: '', to: '', category: '' })}
          >
            Clear filters
          </button>
        </div>
      </section>
      {expenses && expenses.length === 0 ? (
        <section className="panel empty-state">
          <span className="empty-state-mark" aria-hidden="true">✓</span>
          <h2>No pending requests</h2>
          <p>New team requests will appear here when submitted.</p>
        </section>
      ) : null}
      {expenses && expenses.length > 0 ? (
        <section className="table-panel">
          <div className="table-heading">
            <div>
              <h2>Pending approvals</h2>
              <p>Approving or rejecting a request removes it from this list.</p>
            </div>
            <span className="table-count">{expenses.length}</span>
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Date</th>
                  <th>Category</th>
                  <th>Amount</th>
                  <th>Remarks</th>
                  <th>Decision remarks</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((expense) => (
                  <tr key={expense.id}>
                    <td>{expense.employee_name}</td>
                    <td>{expense.date}</td>
                    <td><span className="category-chip">{expense.category}</span></td>
                    <td>₹{Number(expense.amount).toFixed(2)}</td>
                    <td>{expense.remarks}</td>
                    <td>
                      <input
                        type="text"
                        aria-label={`Decision remarks for ${expense.employee_name}'s request`}
                        maxLength={500}
                        value={remarks[expense.id] ?? ''}
                        onChange={(event) => setRemarks((current) => ({
                          ...current,
                          [expense.id]: event.target.value,
                        }))}
                      />
                    </td>
                    <td>
                      <div className="action-group">
                        <button
                          className="button button-approved"
                          type="button"
                          disabled={inFlightId !== null}
                          onClick={() => decide(expense.id, 'approved')}
                        >
                          Approve
                        </button>
                        <button
                          className="button button-danger"
                          type="button"
                          disabled={inFlightId !== null}
                          onClick={() => decide(expense.id, 'rejected')}
                        >
                          Reject
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </PageShell>
  );
}
