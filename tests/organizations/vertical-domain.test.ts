import { describe, expect, it } from 'vitest';
import {
  initialVerticalDefinitions,
  parseVerticalDefinition,
  verticalDefinitionSchemaV1,
  VerticalValidationError,
} from '@/modules/organizations';
import { distributorVerticalPresetKeys } from '@/modules/sites';

describe('vertical definitions', () => {
  it('keeps every initial prototype vertical within the versioned schema', () => {
    expect(Object.keys(initialVerticalDefinitions)).toEqual([
      'general',
      'retail',
      'hospitality',
      'membership',
      'nonprofit',
      'celebrity',
      'church',
      'school',
      'sports_team',
    ]);
    for (const definition of Object.values(initialVerticalDefinitions)) {
      expect(verticalDefinitionSchemaV1.parse(definition)).toEqual(definition);
    }
  });

  it('captures the terminology and experience differences used by Lyra', () => {
    expect(initialVerticalDefinitions.retail.terminology.memberPlural).toBe(
      'customers'
    );
    expect(initialVerticalDefinitions.church.terminology.memberPlural).toBe(
      'givers'
    );
    expect(
      initialVerticalDefinitions.celebrity.navigationLabels.campaigns
    ).toBe('Drops');
    expect(
      initialVerticalDefinitions.nonprofit.experienceProfiles.analytics
    ).toBe('giving');
  });

  it('recommends the matching site preset for every Distributor vertical', () => {
    for (const [verticalKey, presetKey] of Object.entries(
      distributorVerticalPresetKeys
    )) {
      expect(
        initialVerticalDefinitions[
          verticalKey as keyof typeof initialVerticalDefinitions
        ].recommendations.sitePreset
      ).toEqual({ key: presetKey, version: 1 });
    }
  });

  it('fails closed for unsupported schema versions and invalid definitions', () => {
    expect(() =>
      parseVerticalDefinition(2, initialVerticalDefinitions.general)
    ).toThrow(VerticalValidationError);
    expect(() =>
      parseVerticalDefinition(1, {
        ...initialVerticalDefinitions.general,
        presentation: {
          ...initialVerticalDefinitions.general.presentation,
          iconKey: 'arbitrary_component',
        },
      })
    ).toThrow(VerticalValidationError);
  });
});
