import { Link } from 'react-router-dom';

export default function PageShell({
  name,
  role,
  title,
  eyebrow,
  description,
  onLogout,
  children,
}) {
  const initials = name?.trim().charAt(0).toUpperCase() || 'U';

  return (
    <div className="app-shell">
      <header className="topbar">
        <Link className="brand-lockup app-brand" to="/" aria-label="Expense Management home">
          <span className="brand-mark">EM</span>
          <span className="brand-name">
            <strong>Expense Management</strong>
            <small>Spend, clearly managed</small>
          </span>
        </Link>
        <div className="topbar-actions">
          <div className="account-summary">
            <span className="account-avatar" aria-hidden="true">{initials}</span>
            <span className="account-details">
              <strong>{name}</strong>
              <small>{role}</small>
            </span>
          </div>
          <button className="button button-outline" type="button" onClick={onLogout}>
            Logout
          </button>
        </div>
      </header>

      <main className="dashboard-main">
        <header className="page-heading">
          <div>
            <p className="eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="page-description">{description}</p>
          </div>
          <p className="welcome-line">Welcome, {name} ({role})</p>
        </header>
        {children}
      </main>
    </div>
  );
}
