export const DHAKA_TIMEZONE = "Asia/Dhaka";

const dhakaFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DHAKA_TIMEZONE,
  day: "2-digit",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

export function formatDhakaDateTime(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "Invalid date";
  return dhakaFormatter.format(date);
}

/**
 * Convert a UTC Date/ISO string into `YYYY-MM-DDTHH:mm` in Asia/Dhaka (+06:00).
 * Bangladesh Standard Time does not observe daylight saving time.
 */
export function toDhakaDateTimeLocal(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const dhakaMs = date.getTime() + 6 * 60 * 60 * 1000;
  return new Date(dhakaMs).toISOString().slice(0, 16);
}

/**
 * Convert a `datetime-local` value entered in Asia/Dhaka (+06:00) into a UTC ISO string.
 */
export function dhakaDateTimeLocalToIso(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  // `datetime-local` values may or may not include seconds; appending the offset
  // directly works for both `YYYY-MM-DDTHH:mm` and `YYYY-MM-DDTHH:mm:ss`.
  const withOffset = /(?:Z|[+-]\d{2}:\d{2})$/.test(trimmed) ? trimmed : `${trimmed}+06:00`;
  const parsed = new Date(withOffset);
  if (Number.isNaN(parsed.getTime())) return "";
  return parsed.toISOString();
}
