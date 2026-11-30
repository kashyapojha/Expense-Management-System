import { createContext, useContext, useMemo, useState } from 'react';
import { api, clearStoredAuth, readStoredAuth, writeStoredAuth } from './api.js';

const AuthContext = createContext(null);

export const homeByRole = {
  admin: '/admin',
  manager: '/manager',
  user: '/user',
};

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState(readStoredAuth);

  const value = useMemo(() => ({
    token: auth.token,
    name: auth.name,
    role: auth.role,
    managerId: auth.managerId,
    managerName: auth.managerName,
    async login(email, password) {
      const data = await api.post('/api/login', { email, password });
      const next = {
        token: data.token,
        name: data.name,
        role: data.role,
        managerId: data.manager_id,
        managerName: data.manager_name,
      };
      writeStoredAuth(next);
      setAuth(next);
      return next;
    },
    logout() {
      clearStoredAuth();
      setAuth(emptyAuth());
    },
  }), [auth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function emptyAuth() {
  return { token: null, name: null, role: null, managerId: null, managerName: null };
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
