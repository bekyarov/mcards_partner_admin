import { describe, expect, it } from 'vitest';
import {
  configurationKindsForAudience,
  ConfigurationValidationError,
  normalizeAppCompositionDocument,
  parseConfigurationDocument,
  resolveEntitlement,
} from '../../modules/program-config';

describe('typed configuration contracts', () => {
  it('validates closed versioned documents and rejects unknown fields', () => {
    expect(
      parseConfigurationDocument('brand', 1, {
        displayName: 'Future Card',
        colors: {
          primary: '#112233',
          accent: '#AABBCC',
          background: '#FFFFFF',
        },
        terminology: {
          memberSingular: 'member',
          memberPlural: 'members',
          rewardSingular: 'reward',
          rewardPlural: 'rewards',
        },
      })
    ).toMatchObject({ displayName: 'Future Card' });

    expect(() =>
      parseConfigurationDocument('brand', 1, {
        displayName: 'Future Card',
        colors: {
          primary: '#112233',
          accent: '#AABBCC',
          background: '#FFFFFF',
        },
        terminology: {
          memberSingular: 'member',
          memberPlural: 'members',
          rewardSingular: 'reward',
          rewardPlural: 'rewards',
        },
        arbitraryCode: '<script />',
      })
    ).toThrow(ConfigurationValidationError);
    expect(() =>
      parseConfigurationDocument('brand', 2, {})
    ).toThrow(/Unsupported brand schema version/);
  });

  it('defines deterministic audience-specific publish ordering', () => {
    expect(configurationKindsForAudience('public')).toEqual([
      'brand',
      'benefit_program',
      'currency_display',
    ]);
    expect(configurationKindsForAudience('cardholder')).toEqual([
      'brand',
      'card_product',
      'app_composition',
      'benefit_program',
      'currency_display',
      'operational_settings',
    ]);
  });

  it('normalizes legacy app composition into canonical three-state intent', () => {
    expect(
      normalizeAppCompositionDocument(1, {
        homeTitle: 'Nova apps',
        modules: [
          {
            key: 'app.rewards',
            label: 'Rewards',
            enabled: true,
            order: 0,
          },
          {
            key: 'app.partners',
            label: 'Partners',
            enabled: false,
            order: 1,
          },
        ],
      })
    ).toEqual({
      homeTitle: 'Nova apps',
      modules: [
        {
          key: 'app.rewards',
          installState: 'preinstalled',
          order: 0,
        },
        {
          key: 'app.partners',
          installState: 'available',
          order: 1,
        },
      ],
    });

    expect(
      normalizeAppCompositionDocument(2, {
        homeTitle: 'Nova apps',
        modules: [
          {
            key: 'app.wallet',
            installState: 'available',
            order: 0,
          },
        ],
      })
    ).toMatchObject({
      modules: [{ key: 'app.wallet', installState: 'available' }],
    });

    expect(() =>
      normalizeAppCompositionDocument(2, {
        homeTitle: 'Nova apps',
        modules: [
          {
            key: 'app.wallet',
            label: 'Copied provider metadata',
            installState: 'available',
            order: 0,
          },
        ],
      })
    ).toThrow(ConfigurationValidationError);
  });

  it('validates persisted card-designer presentation fields', () => {
    expect(
      parseConfigurationDocument('card_product', 1, {
        name: 'Nova Market Card',
        description: '',
        networkLabel: 'Nova Rewards',
        providerStyling: {
          gradientStart: '#1e3a5f',
          gradientMiddle: null,
          gradientEnd: '#1f8a70',
        },
        presentation: {
          logoMark: 'N',
          cardholder: 'Supporter',
          lastFour: '9024',
          cardBase: '#1e3a5f',
          cardGlow: '#1f8a70',
          backgroundStyle: 'blue-glow',
        },
      })
    ).toMatchObject({
      networkLabel: 'Nova Rewards',
      presentation: { lastFour: '9024' },
    });

    expect(() =>
      parseConfigurationDocument('card_product', 1, {
        name: 'Nova Market Card',
        description: '',
        presentation: {
          logoMark: 'N',
          cardholder: 'Supporter',
          lastFour: '24',
          cardBase: '#1e3a5f',
          cardGlow: '#1f8a70',
        },
      })
    ).toThrow(ConfigurationValidationError);
  });

  it('validates branded-currency earning configuration', () => {
    expect(
      parseConfigurationDocument('benefit_program', 1, {
        name: 'Nova Benefits',
        summary: '',
        rewardModel: 'custom_currency',
        eligibilitySummary: '',
        customCurrency: {
          everydayRate: 1,
          partnerRate: 3,
          welcomeBonus: 500,
          offers: ['dining', 'groceries'],
        },
      })
    ).toMatchObject({
      rewardModel: 'custom_currency',
      customCurrency: { partnerRate: 3 },
    });

    expect(() =>
      parseConfigurationDocument('benefit_program', 1, {
        name: 'Nova Benefits',
        summary: '',
        rewardModel: 'custom_currency',
        eligibilitySummary: '',
        customCurrency: {
          everydayRate: -1,
          partnerRate: 3,
          welcomeBonus: 500,
          offers: [],
        },
      })
    ).toThrow(ConfigurationValidationError);
  });
});

describe('entitlement precedence', () => {
  it('makes a highest-priority deny win and exposes only its provenance', () => {
    expect(
      resolveEntitlement([
        {
          id: 'allow',
          effect: 'allow',
          priority: 10,
          status: 'active',
          constraints: { limits: { cards: 20 } },
        },
        {
          id: 'deny',
          effect: 'deny',
          priority: 10,
          status: 'active',
          constraints: {},
        },
        {
          id: 'lower-deny',
          effect: 'deny',
          priority: 5,
          status: 'active',
          constraints: {},
        },
      ])
    ).toEqual({
      status: 'not_entitled',
      constraints: {},
      contributingGrantIds: ['deny'],
    });
  });

  it('merges winning allows to their strictest limits and intersections', () => {
    expect(
      resolveEntitlement([
        {
          id: 'agency',
          effect: 'allow',
          priority: 20,
          status: 'active',
          constraints: {
            limits: { cards: 20, campaigns: 5 },
            allowedValues: { channels: ['email', 'push'] },
          },
        },
        {
          id: 'platform',
          effect: 'allow',
          priority: 20,
          status: 'active',
          constraints: {
            limits: { cards: 10 },
            allowedValues: { channels: ['email', 'sms'] },
          },
        },
      ])
    ).toEqual({
      status: 'entitled',
      constraints: {
        limits: { cards: 10, campaigns: 5 },
        allowedValues: { channels: ['email'] },
      },
      contributingGrantIds: ['agency', 'platform'],
    });
  });
});
