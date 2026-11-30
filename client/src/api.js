const API_BASE = import.meta.env.PROD ? '' : 'http://localhost:4000';
const STORAGE_KEY = 'auth';

const emptyAuth = () => ({
  token: null,
  name: null,
  role: null,
  managerId: null,
  managerName: null,
});

export function readStoredAuth() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyAuth();
    const data = JSON.parse(raw);
    if (!data?.token) return emptyAuth();
    return {
      token: data.token,
      name: data.name ?? null,
      role: data.role ?? null,
      managerId: data.managerId ?? null,
      managerName: data.managerName ?? null,
    };
  } catch {
    return emptyAuth();
  }
}

export function writeStoredAuth(auth) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    token: auth.token,
    name: auth.name,
    role: auth.role,
    managerId: auth.managerId ?? null,
    managerName: auth.managerName ?? null,
  }));
}

export function clearStoredAuth() {
  localStorage.removeItem(STORAGE_KEY);
}

async function request(method, path, body) {
  const { token } = readStoredAuth();
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  // A failed login is also 401; leave the form up so it can show that error.
  if (response.status === 401 && path !== '/api/login') {
    clearStoredAuth();
    window.location.assign('/login');
  }

  if (response.status === 403) {
    throw new Error(data?.error || 'Forbidden');
  }

  if (!response.ok) {
    throw new Error(data?.error || 'Request failed');
  }

  return data;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  patch: (path, body) => request('PATCH', path, body),
  put: (path, body) => request('PUT', path, body),
  delete: (path) => request('DELETE', path),
};
