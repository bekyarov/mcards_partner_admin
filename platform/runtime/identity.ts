export type Clock = () => Date;
export type IdGenerator = () => string;

export const systemClock: Clock = () => new Date();
export const uuidGenerator: IdGenerator = () => crypto.randomUUID();

export function expiresAfter(
  durationMs: number,
  clock: Clock = systemClock
): Date {
  if (!Number.isSafeInteger(durationMs) || durationMs < 0) {
    throw new RangeError('Duration must be a non-negative safe integer');
  }
  return new Date(clock().getTime() + durationMs);
}
