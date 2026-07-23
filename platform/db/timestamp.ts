export function databaseTimestamp(value: Date | string): Date {
  if (value instanceof Date) return value;

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new TypeError('Database returned an invalid timestamp');
  }
  return parsed;
}
