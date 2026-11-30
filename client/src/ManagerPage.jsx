import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { EXPENSE_CATEGORIES, expenseFilterPath } from './expenseFilters.js';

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
    <main>
      <h1>Welcome, {name} ({role})</h1>
      <button type="button" onClick={onLogout}>Logout</button>
      {error ? <p>{error}</p> : null}
      <div>
        <label htmlFor="filter-from">From</label>
        <input
          id="filter-from"
          type="date"
          value={filters.from}
          onChange={(event) => setFilters((current) => ({ ...current, from: event.target.value }))}
        />
        <label htmlFor="filter-to">To</label>
        <input
          id="filter-to"
          type="date"
          value={filters.to}
          onChange={(event) => setFilters((current) => ({ ...current, to: event.target.value }))}
        />
        <label htmlFor="filter-category">Category</label>
        <select
          id="filter-category"
          value={filters.category}
          onChange={(event) => setFilters((current) => ({ ...current, category: event.target.value }))}
        >
          <option value="">All</option>
          {EXPENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <button type="button" onClick={() => setFilters({ from: '', to: '', category: '' })}>
          Clear
        </button>
      </div>
      {expenses && expenses.length === 0 ? <p>No pending requests</p> : null}
      {expenses && expenses.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Employee name</th>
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
                <td>{expense.category}</td>
                <td>₹{Number(expense.amount).toFixed(2)}</td>
                <td>{expense.remarks}</td>
                <td>
                  <input
                    type="text"
                    maxLength={500}
                    value={remarks[expense.id] ?? ''}
                    onChange={(event) => setRemarks((current) => ({
                      ...current,
                      [expense.id]: event.target.value,
                    }))}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    disabled={inFlightId !== null}
                    onClick={() => decide(expense.id, 'approved')}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    disabled={inFlightId !== null}
                    onClick={() => decide(expense.id, 'rejected')}
                  >
                    Reject
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </main>
  );
}
