// ============================
// Date Utilities — Indian Standard Time (IST)
// ============================
// All date-only strings (YYYY-MM-DD) should use IST, not UTC.
// At 11:30 PM IST, UTC is already the next day — causing wrong date logging.

const IST_TIMEZONE = 'Asia/Kolkata';

/**
 * Returns today's date in YYYY-MM-DD format in IST.
 * Use this instead of `new Date().toISOString().split('T')[0]`
 */
export function todayIST(): string {
  return formatDateIST(new Date());
}

/**
 * Formats a Date object to YYYY-MM-DD in IST.
 */
export function formatDateIST(date: Date): string {
  return date.toLocaleDateString('en-CA', { timeZone: IST_TIMEZONE });
  // 'en-CA' locale gives YYYY-MM-DD format directly
}

/**
 * Returns current date-time ISO string adjusted to IST context.
 * For full timestamps (created_at, updated_at), use new Date().toISOString() —
 * those are stored as UTC in the DB which is correct.
 * This function is for when you need an IST-aware ISO string.
 */
export function nowIST(): Date {
  return new Date(new Date().toLocaleString('en-US', { timeZone: IST_TIMEZONE }));
}

/**
 * Gets the start of today in IST as a Date object.
 */
export function startOfTodayIST(): Date {
  const today = todayIST();
  return new Date(today + 'T00:00:00+05:30');
}
