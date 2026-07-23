export const accessReviewStatuses = [
  'open',
  'completed',
  'cancelled',
] as const;
export type AccessReviewStatus = (typeof accessReviewStatuses)[number];

export const accessReviewDecisions = [
  'pending',
  'retain',
  'revoke_requested',
  'change_requested',
] as const;
export type AccessReviewDecision = (typeof accessReviewDecisions)[number];

export class AccessReviewInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AccessReviewInvariantError';
  }
}

export function canCompleteAccessReview(
  decisions: readonly AccessReviewDecision[]
) {
  return decisions.length > 0 && decisions.every((value) => value !== 'pending');
}

export function accessReviewEscalationState(input: {
  status: AccessReviewStatus;
  dueAt: Date;
  now: Date;
}) {
  return input.status === 'open' && input.dueAt.getTime() < input.now.getTime()
    ? 'overdue'
    : 'on_track';
}
