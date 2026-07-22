import { describe, expect, it } from 'vitest';
import { isCurrentGovernanceAt } from '../../modules/organizations/domain/organization';

const validFrom = new Date('2026-07-01T00:00:00.000Z');
const validUntil = new Date('2026-08-01T00:00:00.000Z');

describe('isCurrentGovernanceAt', () => {
  it('uses a half-open validity interval', () => {
    const relationship = {
      type: 'governs' as const,
      status: 'active' as const,
      validFrom,
      validUntil,
    };

    expect(isCurrentGovernanceAt(relationship, validFrom)).toBe(true);
    expect(
      isCurrentGovernanceAt(
        relationship,
        new Date('2026-07-31T23:59:59.999Z')
      )
    ).toBe(true);
    expect(isCurrentGovernanceAt(relationship, validUntil)).toBe(false);
  });

  it('supports an open-ended active relationship', () => {
    expect(
      isCurrentGovernanceAt(
        {
          type: 'governs',
          status: 'active',
          validFrom,
          validUntil: null,
        },
        new Date('2030-01-01T00:00:00.000Z')
      )
    ).toBe(true);
  });

  it('does not grant access from scheduled or ended relationships', () => {
    for (const status of ['scheduled', 'ended', 'cancelled'] as const) {
      expect(
        isCurrentGovernanceAt(
          {
            type: 'governs',
            status,
            validFrom,
            validUntil: null,
          },
          new Date('2026-07-15T00:00:00.000Z')
        )
      ).toBe(false);
    }
  });

  it('does not grant access before the validity period', () => {
    expect(
      isCurrentGovernanceAt(
        {
          type: 'governs',
          status: 'active',
          validFrom,
          validUntil,
        },
        new Date('2026-06-30T23:59:59.999Z')
      )
    ).toBe(false);
  });
});
