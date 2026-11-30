import { Navigate } from 'react-router-dom';
import { homeByRole, useAuth } from './AuthContext.jsx';

export default function ProtectedRoute({ role, children }) {
  // UX only; the server enforces access.
  const { token, role: currentRole } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  if (currentRole !== role) {
    return <Navigate to={homeByRole[currentRole] || '/login'} replace />;
  }
  return children;
}
