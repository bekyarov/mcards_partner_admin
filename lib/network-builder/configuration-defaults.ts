import type { ConfigurationKind } from '@/modules/program-config';
import type { ResolvedDistributorExperience } from '@/modules/organizations';

export type DistributorConfigurationDefaultsInput = {
  name: string;
  brandColor: string | null;
  defaultCurrency: string;
  timeZone: string;
  contactEmail: string | null;
};

export function distributorConfigurationDefaults(
  model: DistributorConfigurationDefaultsInput,
  experience?: ResolvedDistributorExperience | null
) {
  const safeName = model.name.replace(/[^A-Za-z0-9 ]/g, ' ').trim();
  return {
    brand: {
      displayName: model.name,
      colors: {
        primary: model.brandColor ?? '#122E42',
        accent: '#23C483',
        background: '#FFFFFF',
      },
      terminology: {
        memberSingular:
          experience?.terminology.memberSingular ?? 'member',
        memberPlural: experience?.terminology.memberPlural ?? 'members',
        rewardSingular:
          experience?.terminology.rewardSingular ?? 'reward',
        rewardPlural: experience?.terminology.rewardPlural ?? 'rewards',
      },
    },
    card_product: {
      name: `${model.name} Card`,
      description: '',
      networkLabel: `${model.name} Rewards`,
      providerStyling: {
        gradientStart: model.brandColor ?? '#122E42',
        gradientMiddle: null,
        gradientEnd: '#23C483',
      },
      presentation: {
        logoMark: safeName.slice(0, 1) || 'M',
        cardholder: 'Supporter',
        lastFour: '9024',
        cardBase: model.brandColor ?? '#122E42',
        cardGlow: '#23C483',
      },
    },
    app_composition: {
      homeTitle: `Welcome to ${model.name}`,
      modules: [],
    },
    benefit_program: {
      name: `${model.name} Benefits`,
      summary: '',
      rewardModel: 'none',
      eligibilitySummary: '',
      customCurrency: {
        everydayRate: 1,
        partnerRate: 3,
        welcomeBonus: 500,
        offers: ['dining', 'groceries'],
      },
    },
    currency_display: {
      code: model.defaultCurrency,
      singularName: 'unit',
      pluralName: 'units',
      symbol: model.defaultCurrency,
      precision: 2,
      symbolPosition: 'prefix',
    },
    operational_settings: {
      timeZone: model.timeZone,
      locale: 'en',
      supportEmail: model.contactEmail ?? 'support@example.com',
      statementDescriptor: safeName.toUpperCase().slice(0, 22).padEnd(5, ' X'),
    },
  } satisfies Record<ConfigurationKind, Record<string, unknown>>;
}
