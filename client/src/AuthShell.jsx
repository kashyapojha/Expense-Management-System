export default function AuthShell({ eyebrow, title, description, children }) {
  return (
    <main className="auth-page">
      <div className="auth-layout">
        <section className="auth-story">
          <div className="brand-lockup">
            <span className="brand-mark">EM</span>
            <span className="brand-name">
              <strong>Expense Management</strong>
              <small>Spend, clearly managed</small>
            </span>
          </div>

          <div className="auth-story-copy">
            <p className="story-eyebrow">FINANCE WORKFLOWS, MADE CLEAR</p>
            <h2>Every expense has a clear path.</h2>
            <p>
              A calmer way to submit requests, review team spending, and keep
              everyone in sync.
            </p>
          </div>

          <div className="workflow-card" aria-label="Expense request workflow">
            <div className="workflow-card-heading">
              <span>Request workflow</span>
              <span className="workflow-live"><span /> Easy to follow</span>
            </div>
            <div className="workflow-step">
              <span className="workflow-step-number">01</span>
              <span><strong>Submit</strong><small>Add the expense details</small></span>
              <span className="workflow-check" aria-hidden="true">✓</span>
            </div>
            <div className="workflow-step">
              <span className="workflow-step-number">02</span>
              <span><strong>Review</strong><small>Your manager checks the request</small></span>
              <span className="workflow-step-dot" aria-hidden="true" />
            </div>
            <div className="workflow-step">
              <span className="workflow-step-number">03</span>
              <span><strong>Resolve</strong><small>Track the decision and remarks</small></span>
              <span className="workflow-step-dot" aria-hidden="true" />
            </div>
          </div>

          <p className="auth-story-footer">One workspace for your team's expenses.</p>
          <span className="auth-orbit auth-orbit-one" aria-hidden="true" />
          <span className="auth-orbit auth-orbit-two" aria-hidden="true" />
        </section>

        <section className="auth-content">
          <div className="auth-card">
            <div className="auth-mobile-brand">
              <span className="brand-mark">EM</span>
              <strong>Expense Management</strong>
            </div>
            <p className="eyebrow">{eyebrow}</p>
            <h1>{title}</h1>
            <p className="auth-description">{description}</p>
            {children}
          </div>
          <p className="auth-legal">Secure access for your expense workspace</p>
        </section>
      </div>
    </main>
  );
}
