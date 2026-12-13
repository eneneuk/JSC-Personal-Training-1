/**
 * Centralized UK Date Formatting Utility (DD-MM-YYYY)
 * Ensures all dates displayed across JSC PT & Performance follow day-month-year (e.g., 13-11-2026).
 */

export function formatDateDdMmYyyy(
  input: string | number | Date | null | undefined
): string {
  if (input === null || input === undefined || input === '') return '';

  if (typeof input === 'string') {
    const trimmed = input.trim();
    // Already DD-MM-YYYY
    if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
      return trimmed;
    }
    // Convert DD/MM/YYYY to DD-MM-YYYY
    const slashMatch = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (slashMatch) {
      return `${slashMatch[1]}-${slashMatch[2]}-${slashMatch[3]}`;
    }
    // Standard YYYY-MM-DD or YYYY-MM-DDTHH:mm...
    const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return `${day}-${month}-${year}`;
    }
  }

  const d =
    input instanceof Date
      ? input
      : typeof input === 'number'
        ? new Date(input)
        : new Date(String(input));

  if (Number.isNaN(d.getTime())) {
    return typeof input === 'string' ? input : '';
  }

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export function formatDateWithWeekdayDdMmYyyy(
  input: string | number | Date | null | undefined,
  weekdayStyle: 'short' | 'long' = 'short'
): string {
  if (input === null || input === undefined || input === '') return '';
  const d =
    typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())
      ? new Date(`${input.trim()}T12:00:00`)
      : input instanceof Date
        ? input
        : new Date(input as string | number);

  const ddMmYyyy = formatDateDdMmYyyy(input);
  if (Number.isNaN(d.getTime())) return ddMmYyyy;

  const weekday = d.toLocaleDateString('en-GB', { weekday: weekdayStyle });
  return `${weekday}, ${ddMmYyyy}`;
}

export function formatDateTimeDdMmYyyy(
  input: string | number | Date | null | undefined,
  includeSeconds = false
): string {
  if (input === null || input === undefined || input === '') return '—';
  const d =
    input instanceof Date
      ? input
      : typeof input === 'number'
        ? new Date(input)
        : new Date(String(input));

  if (Number.isNaN(d.getTime())) {
    return typeof input === 'string' ? formatDateDdMmYyyy(input) : '—';
  }

  const datePart = formatDateDdMmYyyy(d);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  if (includeSeconds) {
    const seconds = String(d.getSeconds()).padStart(2, '0');
    return `${datePart}, ${hours}:${minutes}:${seconds}`;
  }
  return `${datePart}, ${hours}:${minutes}`;
}
