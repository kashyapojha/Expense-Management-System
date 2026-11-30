function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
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

export function validateExpense({ date, amount, remarks }) {
  if (
    typeof amount !== 'number'
    || !Number.isFinite(amount)
    || amount <= 0
    || amount > 1_000_000
    || Math.round(amount * 100) / 100 !== amount
  ) {
    return 'Amount must be a number greater than 0';
  }

  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return 'Enter a valid date';
  }
  const [year, month, day] = date.split('-').map(Number);
  if (!isValidCalendarDate(year, month, day)) {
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
  return null;
}
