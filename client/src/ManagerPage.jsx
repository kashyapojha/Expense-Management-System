import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { useAuth } from './AuthContext.jsx';

export default function ManagerPage() {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();
  const [expenses, setExpenses] = useState(null);
  const [remarks, setRemarks] = useState({});
  const [error, setError] = useState('');
  const [inFlightId, setInFlightId] = useState(null);

  async function loadExpenses() {
    const rows = await api.get('/api/expenses/pending');
    setExpenses(rows);
  }

  useEffect(() => {
    loadExpenses().catch((err) => setError(err.message));
  }, []);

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
      await loadExpenses();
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
      {expenses && expenses.length === 0 ? <p>No pending requests</p> : null}
      {expenses && expenses.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Employee name</th>
              <th>Date</th>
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
