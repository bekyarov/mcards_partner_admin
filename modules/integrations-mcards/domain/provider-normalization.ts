import { z } from 'zod';

const uuidSchema = z.string().uuid();
const dateSchema = z.union([z.string(), z.date()]);

export function normalizeProviderUuid(value: unknown): string {
  return uuidSchema.parse(value).toLowerCase();
}

export function normalizeProviderDate(value: unknown): string {
  const parsed = dateSchema.parse(value);
  const date = parsed instanceof Date ? parsed : new Date(parsed);
  if (Number.isNaN(date.valueOf())) throw new Error('invalid_provider_date');
  return date.toISOString();
}

export function normalizeNullableString(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  return z.string().parse(value);
}

export function normalizeCoordinate(
  value: unknown,
  axis: 'latitude' | 'longitude'
): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  const [minimum, maximum] = axis === 'latitude' ? [-90, 90] : [-180, 180];
  if (!Number.isFinite(number) || number < minimum || number > maximum) {
    throw new Error(`invalid_${axis}`);
  }
  return number;
}

export function normalizeStatus<T extends string>(
  value: unknown,
  vocabulary: readonly T[],
  fallback: T
): T {
  if (typeof value !== 'string') return fallback;
  const normalized = value.trim().toLowerCase().replaceAll(' ', '_');
  return vocabulary.includes(normalized as T) ? (normalized as T) : fallback;
}

export function normalizeDecimalString(value: unknown): string {
  const text =
    typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
  if (typeof text !== 'string' || !/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text)) {
    throw new Error('invalid_decimal');
  }
  return text;
}

export function normalizeMinorUnits(value: unknown): bigint {
  const text =
    typeof value === 'number' && Number.isSafeInteger(value)
      ? String(value)
      : value;
  if (typeof text !== 'string' || !/^-?\d+$/.test(text)) {
    throw new Error('invalid_minor_units');
  }
  return BigInt(text);
}

export function normalizePage(input: {
  page?: unknown;
  perPage?: unknown;
  maximumPerPage?: number;
}) {
  const page = Number(input.page ?? 1);
  const perPage = Number(input.perPage ?? 50);
  const maximum = input.maximumPerPage ?? 100;
  if (
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(perPage) ||
    perPage < 1 ||
    perPage > maximum
  ) {
    throw new Error('invalid_pagination');
  }
  return { page, perPage };
}
