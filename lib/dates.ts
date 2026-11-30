import { differenceInCalendarDays, format, isSameMonth, isSameYear, parseISO } from "date-fns";

// Loan dates are calendar days ("YYYY-MM-DD"). The server evaluates "today" in
// UTC, so the client does too when deciding what can be booked.
export const todayIso = () => new Date().toISOString().slice(0, 10);
export const toIsoDate = (date: Date) => format(date, "yyyy-MM-dd");
export const fromIsoDate = (value: string) => parseISO(value);

export const shortDay = (value: string) => format(parseISO(value), "MMM d");
export const longDay = (value: string) => format(parseISO(value), "EEE, MMM d");

export function formatRange(start: string, end: string) {
  const a = parseISO(start);
  const b = parseISO(end);
  if (start === end) return format(a, "EEE, MMM d");
  if (isSameMonth(a, b)) return `${format(a, "MMM d")} – ${format(b, "d")}`;
  if (isSameYear(a, b)) return `${format(a, "MMM d")} – ${format(b, "MMM d")}`;
  return `${format(a, "MMM d, yyyy")} – ${format(b, "MMM d, yyyy")}`;
}

export function dayCount(start: string, end: string) {
  const days = differenceInCalendarDays(parseISO(end), parseISO(start)) + 1;
  return `${days} ${days === 1 ? "day" : "days"}`;
}

export const timestamp = (ms: number) => format(ms, "MMM d, yyyy 'at' h:mm a");
