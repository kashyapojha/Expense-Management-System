import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, homeByRole, useAuth } from './AuthContext.jsx';
import AdminPage from './AdminPage.jsx';
import Login from './Login.jsx';
import Register from './Register.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import UserPage from './UserPage.jsx';
import ManagerPage from './ManagerPage.jsx';

function HomeRedirect() {
  const { token, role } = useAuth();
  if (!token) return <Navigate to="/login" replace />;
  return <Navigate to={homeByRole[role] || '/login'} replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route
            path="/admin"
            element={<ProtectedRoute role="admin"><AdminPage /></ProtectedRoute>}
          />
          <Route
            path="/manager"
            element={<ProtectedRoute role="manager"><ManagerPage /></ProtectedRoute>}
          />
          <Route
            path="/user"
            element={<ProtectedRoute role="user"><UserPage /></ProtectedRoute>}
          />
          <Route path="/" element={<HomeRedirect />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
