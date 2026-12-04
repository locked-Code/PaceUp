export function formatInTimeZone(
  date: Date,
  timeZone: string | null | undefined,
  locales?: string,
  options: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit" }
): string | null {
  if (!timeZone) return null;
  try {
    return new Intl.DateTimeFormat(locales || undefined, { ...options, timeZone }).format(date);
  } catch {
    return null;
  }
}
