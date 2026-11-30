import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { EXPENSE_CATEGORIES, expenseFilterPath } from './expenseFilters.js';
import { formatExpenseAudit } from './expenseAudit.js';
import PageShell from './PageShell.jsx';

export default function UserPage() {
  const { name, role, logout, managerId } = useAuth();
  const navigate = useNavigate();
  const [maxDate] = useState(() => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return `${values.year}-${values.month}-${values.day}`;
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
    <PageShell
      name={name}
      role={role}
      eyebrow="EMPLOYEE WORKSPACE"
      title="My expenses"
      description="Submit a request, keep it organized, and follow every decision in one place."
      onLogout={onLogout}
    >
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      {!managerId ? (
        <p className="alert alert-warning" role="status">
          No manager is assigned yet. Ask an admin to assign a manager before submitting requests.
        </p>
      ) : null}
      {duplicateWarning ? (
        <div className="alert alert-warning" role="alert">
          <p>Looks like a duplicate of an existing request</p>
          <div className="alert-actions">
            <button className="button button-secondary" type="button" onClick={cancelDuplicateWarning}>
              Cancel
            </button>
            <button className="button button-primary" type="button" onClick={submitAnyway} disabled={submitting}>
            Submit anyway
            </button>
          </div>
        </div>
      ) : null}
      <section className="panel">
        <div className="section-heading">
          <div>
            <h2>{editingId === null ? 'New expense request' : 'Edit expense request'}</h2>
            <p>Add the details below. Your request will be sent to your manager.</p>
          </div>
        </div>
        <form className="form-grid" onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="date">Expense date</label>
            <input
              id="date"
              type="date"
              max={maxDate}
              value={date}
              disabled={submitting || duplicateWarning}
              onChange={(event) => setDate(event.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="amount">Amount (INR)</label>
            <input
              id="amount"
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              placeholder="0.00"
              value={amount}
              disabled={submitting || duplicateWarning}
              onChange={(event) => setAmount(event.target.value)}
              required
            />
          </div>
          <div className="field">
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
          </div>
          <div className="field">
            <label htmlFor="remarks">Remarks</label>
            <input
              id="remarks"
              type="text"
              maxLength={500}
              placeholder="What was this expense for?"
              value={remarks}
              disabled={submitting || duplicateWarning}
              onChange={(event) => setRemarks(event.target.value)}
              required
            />
          </div>
          <div className="form-actions">
            <button className="button button-primary" type="submit" disabled={submitting || duplicateWarning}>
              {editingId === null ? 'Submit request' : 'Save changes'}
            </button>
            {editingId !== null ? (
              <button className="button button-secondary" type="button" onClick={resetForm}>
                Cancel edit
              </button>
            ) : null}
          </div>
        </form>
      </section>

      <section className="filter-panel">
        <p className="filter-heading">Filter requests</p>
        <div className="filter-grid">
          <div className="field">
            <label htmlFor="filter-status">Status</label>
            <select
              id="filter-status"
              value={filters.status}
              onChange={(event) => setFilters((current) => ({ ...current, status: event.target.value }))}
            >
              <option value="">All statuses</option>
              <option value="pending">Pending</option>
              <option value="approved">Approved</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>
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
            onClick={() => setFilters({ status: '', from: '', to: '', category: '' })}
          >
            Clear filters
          </button>
        </div>
      </section>

      {expenses && expenses.length === 0 ? (
        <section className="panel empty-state">
          <span className="empty-state-mark" aria-hidden="true">+</span>
          <h2>No requests yet</h2>
          <p>Your submitted expenses will appear here.</p>
        </section>
      ) : null}
      {expenses && expenses.length > 0 ? (
        <section className="table-panel">
          <div className="table-heading">
            <div>
              <h2>Request history</h2>
              <p>Review status and manager feedback for each request.</p>
            </div>
            <span className="table-count">{expenses.length}</span>
          </div>
          <div className="table-scroll">
            <table className="data-table">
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
                    <td><span className="category-chip">{expense.category}</span></td>
                    <td>{expense.remarks}</td>
                    <td>
                      <span className={`status-pill status-${expense.status}`}>{expense.status}</span>
                      {expense.status !== 'pending' ? (
                        <div>{formatExpenseAudit(expense)}</div>
                      ) : null}
                    </td>
                    <td>{expense.manager_remarks || '—'}</td>
                    <td>
                      {expense.status === 'pending' ? (
                        <div className="action-group">
                          <button
                            className="button button-quiet"
                            type="button"
                            disabled={withdrawingId !== null}
                            onClick={() => editExpense(expense)}
                          >
                            Edit
                          </button>
                          <button
                            className="button button-danger"
                            type="button"
                            disabled={withdrawingId !== null}
                            onClick={() => withdrawExpense(expense)}
                          >
                            {withdrawingId === expense.id ? 'Withdrawing...' : 'Withdraw'}
                          </button>
                        </div>
                      ) : null}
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
