import { describe, expect, it } from 'vitest';
import {
  canTransitionDistributorTransfer,
  distributorTransferStatuses,
  isTerminalDistributorTransferStatus,
} from '../../modules/organizations/domain/organization';

describe('Distributor transfer lifecycle', () => {
  it('requires ordered two-party approval before execution', () => {
    expect(canTransitionDistributorTransfer('requested', 'source_approved')).toBe(true);
    expect(canTransitionDistributorTransfer('source_approved', 'target_approved')).toBe(true);
    expect(canTransitionDistributorTransfer('target_approved', 'executing')).toBe(true);
    expect(canTransitionDistributorTransfer('executing', 'completed')).toBe(true);

    expect(canTransitionDistributorTransfer('requested', 'target_approved')).toBe(false);
    expect(canTransitionDistributorTransfer('source_approved', 'executing')).toBe(false);
    expect(canTransitionDistributorTransfer('completed', 'executing')).toBe(false);
  });

  it('only allows cancellation before or during recoverable failure', () => {
    for (const status of [
      'requested',
      'source_approved',
      'target_approved',
      'scheduled',
      'failed',
    ] as const) {
      expect(canTransitionDistributorTransfer(status, 'cancelled')).toBe(true);
    }
    expect(canTransitionDistributorTransfer('executing', 'cancelled')).toBe(false);
    expect(canTransitionDistributorTransfer('completed', 'cancelled')).toBe(false);
  });

  it('supports scheduled execution and explicit failed-job recovery', () => {
    expect(canTransitionDistributorTransfer('target_approved', 'scheduled')).toBe(true);
    expect(canTransitionDistributorTransfer('scheduled', 'executing')).toBe(true);
    expect(canTransitionDistributorTransfer('executing', 'failed')).toBe(true);
    expect(canTransitionDistributorTransfer('failed', 'scheduled')).toBe(true);
    expect(canTransitionDistributorTransfer('scheduled', 'completed')).toBe(false);
  });

  it('keeps completed and cancelled transfers terminal', () => {
    for (const status of distributorTransferStatuses) {
      expect(isTerminalDistributorTransferStatus(status)).toBe(
        status === 'completed' || status === 'cancelled'
      );
    }
  });
});
