import contractRegistry from '../../docs/contracts/mcards/2026-07-23/operations.json';
import { describe, expect, it } from 'vitest';
import {
  distributionOperations,
  registeredProviderOperations,
  safeWebhookSchema,
} from '../../modules/integrations-mcards';

describe('L05 distribution diagnostics contract coverage', () => {
  it('registers every approved L05 Admin, Marketer, and Webhooks GET', () => {
    const expected = contractRegistry.operations
      .filter(
        ({ api, method, phase }) =>
          ['admin', 'marketer', 'webhooks'].includes(api) &&
          method === 'GET' &&
          phase === 'L05'
      )
      .map(({ key }) => key)
      .sort();
    const registered = registeredProviderOperations()
      .filter(({ key }) => expected.includes(key))
      .map(({ key }) => key)
      .sort();
    expect(expected).toHaveLength(19);
    expect(Object.keys(distributionOperations)).toHaveLength(19);
    expect(registered).toEqual(expected);
  });

  it('strips webhook authentication material from diagnostics', () => {
    const parsed = safeWebhookSchema.parse({
      webhook_uuid: '15000000-0000-4000-8000-000000000001',
      webhook_url: 'https://hooks.example.test/mcards',
      status: 'active',
      webhook_event_type: 'transaction.created',
      basic_auth_username: 'operator',
      basic_auth_secret: 'must-not-escape',
      hmac_secret: 'must-not-escape-either',
    });
    expect(parsed).toEqual({
      webhook_uuid: '15000000-0000-4000-8000-000000000001',
      webhook_url: 'https://hooks.example.test/mcards',
      status: 'active',
      webhook_event_type: 'transaction.created',
    });
    expect(JSON.stringify(parsed)).not.toContain('secret');
    expect(JSON.stringify(parsed)).not.toContain('operator');
  });
});
