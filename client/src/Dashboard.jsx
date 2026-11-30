import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext.jsx';

export default function Dashboard() {
  const { name, role, logout } = useAuth();
  const navigate = useNavigate();

  function onLogout() {
    logout();
    navigate('/login');
  }

  return (
    <main>
      <h1>Welcome, {name} ({role})</h1>
      <button type="button" onClick={onLogout}>Logout</button>
    </main>
  );
}
