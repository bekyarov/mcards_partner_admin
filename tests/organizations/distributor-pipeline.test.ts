import { describe, expect, it } from 'vitest';
import { deriveDistributorPipelineStage } from '../../modules/organizations';

describe('Distributor pipeline projection', () => {
  it.each([
    ['archived', 'live', 'accepted', 'archived'],
    ['suspended', 'live', 'accepted', 'suspended'],
    ['active', 'suspended', 'accepted', 'suspended'],
    ['active', 'live', 'pending', 'active'],
    ['active', 'ready', 'accepted', 'ready'],
    ['active', 'mapping_required', 'pending', 'invited'],
    ['active', 'mapping_required', 'accepted', 'invited'],
    ['active', 'mapping_error', 'expired', 'provisioned'],
  ] as const)(
    'maps organization %s, launch %s, and invitation %s to %s',
    (
      organizationStatus,
      launchState,
      ownerInvitationStatus,
      expected
    ) => {
      expect(
        deriveDistributorPipelineStage({
          organizationStatus,
          launchState,
          ownerInvitationStatus,
        })
      ).toBe(expected);
    }
  );
});
