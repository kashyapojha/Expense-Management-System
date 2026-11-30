export const EXPENSE_CATEGORIES = ['Travel', 'Food', 'Accommodation', 'Office', 'Other'];

function localDateString(date) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function isValidCalendarDate(year, month, day) {
  if (year < 1 || month < 1 || month > 12) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31, leapYear ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31,
  ][month - 1];
  return day >= 1 && day <= daysInMonth;
}

export function isValidDateString(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  return isValidCalendarDate(year, month, day);
}

export function validateExpense({ date, amount, remarks, category }) {
  if (
    typeof amount !== 'number'
    || !Number.isFinite(amount)
    || amount <= 0
    || amount > 1_000_000
    || Math.round(amount * 100) / 100 !== amount
  ) {
    return 'Amount must be a number greater than 0';
  }

  if (!isValidDateString(date)) {
    return 'Enter a valid date';
  }
  if (date > localDateString(new Date())) {
    return 'Date cannot be in the future';
  }

  if (typeof remarks !== 'string' || !remarks.trim()) {
    return 'Remarks are required';
  }
  if (remarks.trim().length > 500) {
    return 'Remarks must be 500 characters or fewer';
  }
  if (!EXPENSE_CATEGORIES.includes(category)) {
    return 'Select a valid category';
  }
  return null;
}

export function validateExpenseFilters({ status, from, to, category }) {
  if (
    status !== undefined
    && (typeof status !== 'string' || !['pending', 'approved', 'rejected'].includes(status))
  ) {
    return 'Invalid status filter';
  }
  if (from !== undefined && !isValidDateString(from)) {
    return 'From date must be a valid YYYY-MM-DD date';
  }
  if (to !== undefined && !isValidDateString(to)) {
    return 'To date must be a valid YYYY-MM-DD date';
  }
  if (category !== undefined && !EXPENSE_CATEGORIES.includes(category)) {
    return 'Invalid category filter';
  }
  return null;
}
