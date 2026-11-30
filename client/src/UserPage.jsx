import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';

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
  const [expenses, setExpenses] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function loadExpenses() {
    const rows = await api.get('/api/expenses/mine');
    setExpenses(rows);
  }

  useEffect(() => {
    loadExpenses().catch((err) => setError(err.message));
  }, []);

  function onLogout() {
    logout();
    navigate('/login');
  }

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await api.post('/api/expenses', {
        date,
        amount: amount === '' ? '' : Number(amount),
        remarks,
      });
      setDate('');
      setAmount('');
      setRemarks('');
      await loadExpenses();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main>
      <h1>Welcome, {name} ({role})</h1>
      <button type="button" onClick={onLogout}>Logout</button>
      {error ? <p>{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="date">Date</label>
        <input
          id="date"
          type="date"
          max={maxDate}
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <label htmlFor="amount">Amount</label>
        <input
          id="amount"
          type="number"
          step="0.01"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
        <label htmlFor="remarks">Remarks</label>
        <input
          id="remarks"
          type="text"
          maxLength={500}
          value={remarks}
          onChange={(event) => setRemarks(event.target.value)}
        />
        <button type="submit" disabled={submitting}>Submit</button>
      </form>
      {expenses && expenses.length === 0 ? <p>No requests yet</p> : null}
      {expenses && expenses.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Amount</th>
              <th>Remarks</th>
              <th>Status</th>
              <th>Manager remarks</th>
            </tr>
          </thead>
          <tbody>
            {expenses.map((expense) => (
              <tr key={expense.id}>
                <td>{expense.date}</td>
                <td>₹{Number(expense.amount).toFixed(2)}</td>
                <td>{expense.remarks}</td>
                <td>{expense.status}</td>
                <td>{expense.manager_remarks}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
    </main>
  );
}
