import { z } from 'zod';

const keysetCursorSchema = z.object({
  v: z.literal(1),
  at: z.iso.datetime({ offset: true }),
  id: z.uuid(),
});

export type KeysetCursor = z.infer<typeof keysetCursorSchema>;

export class InvalidCursorError extends Error {
  constructor() {
    super('The pagination cursor is invalid');
    this.name = 'InvalidCursorError';
  }
}

/** Stable opaque cursor for `(timestamp, UUID)` keyset ordering. */
export function encodeKeysetCursor(input: {
  timestamp: Date | string;
  id: string;
}): string {
  const cursor = keysetCursorSchema.parse({
    v: 1,
    at:
      input.timestamp instanceof Date
        ? input.timestamp.toISOString()
        : input.timestamp,
    id: input.id,
  });
  return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
}

export function decodeKeysetCursor(value: string): KeysetCursor {
  if (!value || value.length > 512 || !/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new InvalidCursorError();
  }
  try {
    const raw = Buffer.from(value, 'base64url').toString('utf8');
    const result = keysetCursorSchema.safeParse(JSON.parse(raw));
    if (!result.success) throw new InvalidCursorError();
    return result.data;
  } catch (error) {
    if (error instanceof InvalidCursorError) throw error;
    throw new InvalidCursorError();
  }
}

export function normalizedPageSize(
  value: string | number | null | undefined,
  defaults: { default: number; maximum: number } = {
    default: 25,
    maximum: 100,
  }
) {
  if (value === null || value === undefined || value === '') {
    return defaults.default;
  }
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new InvalidCursorError();
  }
  return Math.min(parsed, defaults.maximum);
}
