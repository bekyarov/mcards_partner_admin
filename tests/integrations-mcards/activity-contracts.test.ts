import contractRegistry from '../../docs/contracts/mcards/2026-07-23/operations.json';
import { describe, expect, it } from 'vitest';
import {
  activityOperations,
  boundedActivityWindow,
  campaignSchema,
  currencySchema,
  registeredProviderOperations,
  roundUpConfigurationSchema,
} from '../../modules/integrations-mcards';

describe('L04 activity contract coverage', () => {
  it('registers every L04 Distributor and Currency GET operation', () => {
    const expected = contractRegistry.operations
      .filter(
        ({ api, method, phase }) =>
          ['distributors', 'currency'].includes(api) &&
          method === 'GET' &&
          phase === 'L04'
      )
      .map(({ key }) => key)
      .sort();
    const registered = registeredProviderOperations()
      .filter(({ key }) => expected.includes(key))
      .map(({ key }) => key)
      .sort();
    expect(expected).toHaveLength(33);
    expect(registered).toEqual(expected);
    expect(Object.keys(activityOperations)).toHaveLength(33);
  });

  it('enforces bounded transaction windows', () => {
    const now = new Date('2026-07-23T12:00:00Z');
    expect(
      boundedActivityWindow({
        from: '2026-07-01T00:00:00Z',
        to: '2026-07-23T00:00:00Z',
        now,
      })
    ).toEqual({
      from: '2026-07-01T00:00:00.000Z',
      to: '2026-07-23T00:00:00.000Z',
    });
    expect(() =>
      boundedActivityWindow({
        from: '2025-01-01T00:00:00Z',
        to: '2026-07-23T00:00:00Z',
        now,
      })
    ).toThrow('invalid_activity_window');
    expect(() =>
      boundedActivityWindow({
        from: '2026-07-24T00:00:00Z',
        to: '2026-07-23T00:00:00Z',
        now,
      })
    ).toThrow('invalid_activity_window');
  });

  it('rejects malformed campaign, currency, and round-up resources', () => {
    expect(
      campaignSchema.safeParse({
        card_campaign_uuid: 'not-a-uuid',
        name: 'Campaign',
      }).success
    ).toBe(false);
    expect(
      currencySchema.safeParse({
        currency_uuid: '11111111-1111-4111-8111-111111111111',
        currency_name: 'Points',
        currency_status: 'active',
      }).success
    ).toBe(false);
    expect(
      roundUpConfigurationSchema.safeParse({
        uuid: '11111111-1111-4111-8111-111111111111',
        cardholder_card_uuid: '22222222-2222-4222-8222-222222222222',
      }).success
    ).toBe(false);
  });
});
