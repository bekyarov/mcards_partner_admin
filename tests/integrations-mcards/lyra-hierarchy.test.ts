import { describe, expect, it } from 'vitest';
import {
  assertCardholderBelongsToMappedPrograms,
  composeProviderPath,
  lyraHierarchyOperations,
  projectCardholder,
  providerCardholderListSchema,
  providerDistributorCardListSchema,
} from '../../modules/integrations-mcards';

const programId = '11111111-1111-4111-8111-111111111111';
const cardholder = {
  cardholder_uuid: '22222222-2222-4222-8222-222222222222',
  first_name: 'Ada',
  last_name: 'Lovelace',
  email: 'ada@example.com',
  phone: '+40700123456',
  joined_at: '2026-07-23T10:00:00+02:00',
  status: 'active',
  cardholder_cards: [
    {
      cardholder_card_uuid: '33333333-3333-4333-8333-333333333333',
      last_four: '3456',
      status: 'active' as const,
      distributor_card: {
        distributor_card_uuid: programId,
        distributor_card_title: 'Member card',
      },
    },
  ],
};

describe('Lyra mapped hierarchy', () => {
  it('projects full PII only when the local authorization policy requests it', () => {
    expect(projectCardholder(cardholder, 'full')).toMatchObject({
      displayName: 'Ada Lovelace',
      email: 'ada@example.com',
      phone: '+40700123456',
      joinedAt: '2026-07-23T08:00:00.000Z',
    });
    expect(projectCardholder(cardholder, 'masked')).toMatchObject({
      email: 'a***@example.com',
      phone: '********3456',
    });
  });

  it('fails when a provider child is not under an explicitly mapped program', () => {
    expect(() =>
      assertCardholderBelongsToMappedPrograms(cardholder, [programId])
    ).not.toThrow();
    expect(() =>
      assertCardholderBelongsToMappedPrograms(cardholder, [
        '44444444-4444-4444-8444-444444444444',
      ])
    ).toThrow('provider_child_mapping_mismatch');
  });

  it('validates list envelopes and rejects malformed or unbounded pagination', () => {
    expect(
      providerCardholderListSchema.safeParse({
        cardholders: [],
        pagination: { page: 1, per_page: 40, total_count: 0 },
      }).success
    ).toBe(true);
    expect(
      providerDistributorCardListSchema.safeParse({
        distributor_cards: [],
        pagination: { page: 1, per_page: 101, total_count: 0 },
      }).success
    ).toBe(false);
    expect(
      providerCardholderListSchema.safeParse({
        cardholders: null,
        pagination: {},
      }).success
    ).toBe(false);
  });

  it('composes only the registered mapped parent path', () => {
    expect(
      composeProviderPath(lyraHierarchyOperations.distributor, {
        distributor_uuid: programId,
      })
    ).toBe(`/api/distributors/v1/distributors/${programId}`);
    expect(() =>
      composeProviderPath(lyraHierarchyOperations.distributor, {
        distributor_uuid: programId,
        marketer_uuid: programId,
      })
    ).toThrow('invalid_provider_path_parameters');
  });
});
