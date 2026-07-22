import { describe, expect, it } from 'vitest';
import {
  canAcceptInvitation,
  canTransitionInvitation,
  createInvitationToken,
  effectiveInvitationStatus,
  hashInvitationToken,
  isInvitationScopeShapeValid,
  isValidInvitationEmail,
  normalizeInvitationEmail,
} from '../../modules/identity-access/domain/invitation';
import { HmacInvitationTokenService } from '../../platform/security/invitation-token';

describe('invitation lifecycle', () => {
  const expiresAt = new Date('2026-08-01T00:00:00.000Z');

  it('expires pending invitations at the exact expiry boundary', () => {
    const invitation = { status: 'pending' as const, expiresAt };

    expect(
      effectiveInvitationStatus(
        invitation,
        new Date('2026-07-31T23:59:59.999Z')
      )
    ).toBe('pending');
    expect(effectiveInvitationStatus(invitation, expiresAt)).toBe('expired');
    expect(canAcceptInvitation(invitation, expiresAt)).toBe(false);
  });

  it('only permits pending invitations to enter a terminal state', () => {
    expect(canTransitionInvitation('pending', 'accepted')).toBe(true);
    expect(canTransitionInvitation('pending', 'revoked')).toBe(true);
    expect(canTransitionInvitation('accepted', 'revoked')).toBe(false);
    expect(canTransitionInvitation('expired', 'accepted')).toBe(false);
  });
});

describe('invitation input normalization', () => {
  it('normalizes email consistently without provider-specific rewriting', () => {
    expect(normalizeInvitationEmail('  Person.Name+tag@EXAMPLE.COM ')).toBe(
      'person.name+tag@example.com'
    );
    expect(isValidInvitationEmail('person@example.com')).toBe(true);
    expect(isValidInvitationEmail('not-an-email')).toBe(false);
  });

  it('requires selected scope to contain unique distributors only', () => {
    expect(
      isInvitationScopeShapeValid({
        type: 'selected_distributors',
        distributorOrganizationIds: ['distributor-1'],
      })
    ).toBe(true);
    expect(
      isInvitationScopeShapeValid({
        type: 'selected_distributors',
        distributorOrganizationIds: [],
      })
    ).toBe(false);
    expect(
      isInvitationScopeShapeValid({
        type: 'all_governed',
        distributorOrganizationIds: ['distributor-1'],
      })
    ).toBe(false);
  });
});

describe('invitation tokens', () => {
  it('stores only a SHA-256 hash for randomly generated bearer tokens', async () => {
    const material = await createInvitationToken();

    expect(material.token).toHaveLength(64);
    expect(material.tokenHash).toHaveLength(64);
    expect(material.tokenHash).toBe(await hashInvitationToken(material.token));
    expect(material.tokenHash).not.toBe(material.token);
  });

  it('materializes the same token from a versioned HMAC key', async () => {
    const key = new Uint8Array(32).fill(7);
    const service = new HmacInvitationTokenService(3, new Map([[3, key]]));

    const issued = await service.issue(
      '00000000-0000-4000-8000-000000000001',
      1
    );
    const materialized = await service.materialize(
      '00000000-0000-4000-8000-000000000001',
      1,
      3
    );

    expect(materialized).toEqual(issued);
    expect(issued.keyVersion).toBe(3);
  });
});
