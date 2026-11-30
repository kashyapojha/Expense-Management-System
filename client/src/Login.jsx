import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { homeByRole, useAuth } from './AuthContext.jsx';
import AuthShell from './AuthShell.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function onSubmit(event) {
    event.preventDefault();
    setError('');
    try {
      const session = await login(email, password);
      navigate(homeByRole[session.role] || '/');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AuthShell
      eyebrow="Welcome back"
      title="Sign in to your account"
      description="Pick up where you left off and keep your expense requests moving."
    >
      {error ? <p className="alert alert-error" role="alert">{error}</p> : null}
      <form className="stack-form" onSubmit={onSubmit}>
        <label htmlFor="email">Email address</label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <button className="button button-primary" type="submit">Log in</button>
      </form>
      <p className="auth-switch">
        New to Expense Management? <Link to="/register">Create an account</Link>
      </p>
    </AuthShell>
  );
}
