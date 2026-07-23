import { describe, expect, it } from 'vitest';
import {
  accessReviewEscalationState,
  canCompleteAccessReview,
} from '../../modules/identity-access/domain/access-review';

describe('access review lifecycle', () => {
  it('only completes a non-empty review after every item is decided', () => {
    expect(canCompleteAccessReview([])).toBe(false);
    expect(canCompleteAccessReview(['retain', 'pending'])).toBe(false);
    expect(
      canCompleteAccessReview([
        'retain',
        'revoke_requested',
        'change_requested',
      ])
    ).toBe(true);
  });

  it('escalates only open reviews after their due date', () => {
    const now = new Date('2026-07-23T12:00:00.000Z');
    expect(
      accessReviewEscalationState({
        status: 'open',
        dueAt: new Date('2026-07-23T11:59:59.999Z'),
        now,
      })
    ).toBe('overdue');
    expect(
      accessReviewEscalationState({
        status: 'open',
        dueAt: now,
        now,
      })
    ).toBe('on_track');
    expect(
      accessReviewEscalationState({
        status: 'completed',
        dueAt: new Date('2026-07-01T00:00:00.000Z'),
        now,
      })
    ).toBe('on_track');
  });
});
