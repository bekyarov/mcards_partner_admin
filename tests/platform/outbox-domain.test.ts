import { describe, expect, it } from 'vitest';
import {
  jobAttemptOutcomes,
  NonRetryableJobError,
  outboxRetryDelaySeconds,
} from '../../platform/jobs/domain/job';

describe('outbox retry policy', () => {
  it('uses bounded exponential retry delay', () => {
    expect(outboxRetryDelaySeconds(1)).toBe(15);
    expect(outboxRetryDelaySeconds(2)).toBe(30);
    expect(outboxRetryDelaySeconds(3)).toBe(60);
    expect(outboxRetryDelaySeconds(20)).toBe(3_600);
  });

  it('normalizes invalid early attempt counts and records cancellation', () => {
    expect(outboxRetryDelaySeconds(0)).toBe(15);
    expect(outboxRetryDelaySeconds(-10)).toBe(15);
    expect(jobAttemptOutcomes).toContain('cancelled');
    expect(new NonRetryableJobError('invalid_payload')).toMatchObject({
      name: 'NonRetryableJobError',
      code: 'invalid_payload',
    });
  });
});
