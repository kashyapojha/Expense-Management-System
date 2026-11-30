export const EXPENSE_CATEGORIES = ['Travel', 'Food', 'Accommodation', 'Office', 'Other'];

export function expenseFilterPath(path, filters) {
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  const query = params.toString();
  return query ? `${path}?${query}` : path;
}
