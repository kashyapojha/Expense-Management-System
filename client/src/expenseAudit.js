export function formatExpenseAudit(expense) {
  if (expense.status === 'pending') return 'Pending';

  const decision = expense.status === 'approved' ? 'Approved' : 'Rejected';
  const decidedBy = expense.decided_by_name || 'Unknown';
  if (!expense.decided_at) return `${decision} by ${decidedBy} on unknown date`;

  const timestamp = expense.decided_at.includes('T')
    ? expense.decided_at
    : `${expense.decided_at.replace(' ', 'T')}Z`;
  const date = new Date(timestamp);
  const dateTime = Number.isNaN(date.getTime())
    ? expense.decided_at
    : new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(date);
  return `${decision} by ${decidedBy} on ${dateTime}`;
}
