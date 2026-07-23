import contractRegistry from '../../docs/contracts/mcards/2026-07-23/operations.json';
import { describe, expect, it } from 'vitest';
import {
  lyraOperationUsageByKey,
  registeredProviderOperations,
} from '../../modules/integrations-mcards';

describe('L07 modern GET coverage audit', () => {
  it('registers and assigns a concrete surface to every Lyra-approved GET', () => {
    const expected = contractRegistry.operations
      .filter(
        ({ method, phase }) =>
          method === 'GET' &&
          ['L02', 'L03', 'L04', 'L05'].includes(phase)
      )
      .map(({ key }) => key)
      .sort();
    const registered = new Set(
      registeredProviderOperations().map(({ key }) => key)
    );
    const usage = lyraOperationUsageByKey();
    expect(expected).toHaveLength(94);
    expect(expected.filter((key) => !registered.has(key))).toEqual([]);
    expect(expected.filter((key) => !usage.has(key))).toEqual([]);
    expect(
      expected.filter((key) => {
        const item = usage.get(key);
        return !item?.surface || !item.rationale;
      })
    ).toEqual([]);
  });
});
