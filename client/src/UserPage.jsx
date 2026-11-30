import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { EXPENSE_CATEGORIES, expenseFilterPath } from './expenseFilters.js';

export default function UserPage() {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const [maxDate] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  });
  const [date, setDate] = useState('');
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [category, setCategory] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [withdrawingId, setWithdrawingId] = useState(null);
  const [duplicateWarning, setDuplicateWarning] = useState(false);
  const [pendingSubmission, setPendingSubmission] = useState(null);
  const [expenses, setExpenses] = useState(null);
  const [filters, setFilters] = useState({ status: '', from: '', to: '', category: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadExpenses(activeFilters = filters) {
    const rows = await api.get(expenseFilterPath('/api/expenses/mine', activeFilters));
    setExpenses(rows);
  }

  useEffect(() => {
    loadExpenses(filters).catch((err) => setError(err.message));
  }, [filters]);

  function onLogout() {
    logout();
    navigate('/login');
  }

  function resetForm() {
    setDate('');
    setAmount('');
    setRemarks('');
    setCategory('');
    setEditingId(null);
  }

  async function saveExpense(body) {
    if (editingId === null) {
      await api.post('/api/expenses', body);
    } else {
      await api.put(`/api/expenses/${editingId}`, body);
    }
    resetForm();
    setDuplicateWarning(false);
    setPendingSubmission(null);
    await loadExpenses(filters);
  }

  function editExpense(expense) {
    setDuplicateWarning(false);
    setPendingSubmission(null);
    setDate(expense.date);
    setAmount(String(expense.amount));
    setCategory(expense.category);
    setRemarks(expense.remarks ?? '');
    setEditingId(expense.id);
    setError('');
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const body = {
        date,
        amount: amount === '' ? '' : Number(amount),
        remarks,
        category,
      };
      if (editingId === null) {
        let duplicate = false;
        try {
          const params = new URLSearchParams({ date, amount });
          const result = await api.get(`/api/expenses/check-duplicate?${params}`);
          duplicate = result.duplicate;
        } catch {
          duplicate = false;
        }
        if (duplicate) {
          setPendingSubmission(body);
          setDuplicateWarning(true);
          return;
        }
      }
      await saveExpense(body);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function submitAnyway() {
    if (!pendingSubmission) return;
    setError('');
    setSubmitting(true);
    try {
      await saveExpense(pendingSubmission);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  function cancelDuplicateWarning() {
    setDuplicateWarning(false);
    setPendingSubmission(null);
  }

  async function withdrawExpense(expense) {
    if (!window.confirm('Withdraw this pending expense?')) return;

    setError('');
    setWithdrawingId(expense.id);
    try {
      await api.delete(`/api/expenses/${expense.id}`);
      if (editingId === expense.id) resetForm();
      await loadExpenses(filters);
    } catch (err) {
      setError(err.message);
    } finally {
      setWithdrawingId(null);
    }
  }

  return (
    <main>
      <h1>Welcome, {name} ({role})</h1>
      <button type="button" onClick={onLogout}>Logout</button>
      {error ? <p>{error}</p> : null}
      {duplicateWarning ? (
        <div role="alert">
          <p>Looks like a duplicate of an existing request</p>
          <button type="button" onClick={cancelDuplicateWarning}>Cancel</button>
          <button type="button" onClick={submitAnyway} disabled={submitting}>
            Submit anyway
          </button>
        </div>
      ) : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="date">Date</label>
        <input
          id="date"
          type="date"
          max={maxDate}
          value={date}
          disabled={submitting || duplicateWarning}
          onChange={(event) => setDate(event.target.value)}
        />
        <label htmlFor="amount">Amount</label>
        <input
          id="amount"
          type="number"
          step="0.01"
          value={amount}
          disabled={submitting || duplicateWarning}
          onChange={(event) => setAmount(event.target.value)}
        />
        <label htmlFor="remarks">Remarks</label>
        <input
          id="remarks"
          type="text"
          maxLength={500}
          value={remarks}
          disabled={submitting || duplicateWarning}
          onChange={(event) => setRemarks(event.target.value)}
        />
        <label htmlFor="category">Category</label>
        <select
          id="category"
          required
          value={category}
          disabled={submitting || duplicateWarning}
          onChange={(event) => setCategory(event.target.value)}
        >
          <option value="" disabled>Select a category</option>
          {EXPENSE_CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <button type="submit" disabled={submitting || duplicateWarning}>
          {editingId === null ? 'Submit' : 'Save changes'}
        </button>
        {editingId !== null ? (
          <button type="button" onClick={resetForm}>Cancel</button>
        ) : null}
      </form>

      <div>
        <label htmlFor="filter-status">Status</label>
        <select
          id="filter-status"
          value={filters.status}
          onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}
        >
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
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
        <button type="button" onClick={() => setFilters({ status: '', from: '', to: '', category: '' })}>
          Clear
        </button>
      </div>

      {expenses && expenses.length === 0 ? <p>No requests yet</p> : null}
      {expenses && expenses.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Amount</th>
              <th>Category</th>
              <th>Remarks</th>
              <th>Status</th>
              <th>Manager remarks</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((expense) => (
              <tr key={expense.id}>
                <td>{expense.date}</td>
                <td>₹{Number(expense.amount).toFixed(2)}</td>
                <td>{expense.category}</td>
                <td>{expense.remarks}</td>
                <td>{expense.status}</td>
                <td>{expense.manager_remarks}</td>
                <td>
                  {expense.status === 'pending' ? (
                    <>
                      <button
                        type="button"
                        disabled={withdrawingId !== null}
                        onClick={() => editExpense(expense)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={withdrawingId !== null}
                        onClick={() => withdrawExpense(expense)}
                      >
                        {withdrawingId === expense.id ? 'Withdrawing...' : 'Withdraw'}
                      </button>
                    </>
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
