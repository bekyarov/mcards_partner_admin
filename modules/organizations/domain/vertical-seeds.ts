import type { VerticalDefinitionV1 } from './vertical';
import { distributorSitePresetKeyForVertical } from '@/modules/sites/domain/presets';

function definition(
  input: Omit<VerticalDefinitionV1, 'schemaVersion' | 'recommendations'> & {
    recommendations?: VerticalDefinitionV1['recommendations'];
  }
): VerticalDefinitionV1 {
  return {
    schemaVersion: 1,
    ...input,
    recommendations: input.recommendations ?? {
      featureKeys: [],
      sitePreset: { key: 'distributor_general', version: 1 },
    },
  };
}

function sitePresetRecommendation(verticalKey: string) {
  return {
    featureKeys: [],
    sitePreset: {
      key: distributorSitePresetKeyForVertical(verticalKey),
      version: 1 as const,
    },
  };
}

const general = definition({
  presentation: {
    label: 'General',
    description:
      'A flexible card program for Distributors that do not fit a specialized experience.',
    iconKey: 'building',
  },
  terminology: {
    memberSingular: 'member',
    memberPlural: 'members',
    rewardSingular: 'reward',
    rewardPlural: 'rewards',
    activitySingular: 'activity',
    activityPlural: 'activity',
  },
  navigationLabels: {
    cardholders: 'Members',
    campaigns: 'Campaigns',
    benefits: 'Benefits',
    analytics: 'Analytics',
  },
  experienceProfiles: {
    campaigns: 'standard',
    analytics: 'standard',
    onboarding: 'standard',
  },
});

export const initialVerticalDefinitions = {
  general,
  retail: definition({
    presentation: {
      label: 'Retail',
      description: 'Stores, cafés, local merchants, and loyalty programs.',
      iconKey: 'store',
    },
    terminology: {
      memberSingular: 'customer',
      memberPlural: 'customers',
      rewardSingular: 'reward',
      rewardPlural: 'rewards',
      activitySingular: 'transaction',
      activityPlural: 'transactions',
    },
    navigationLabels: {
      cardholders: 'Customers',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Analytics',
    },
    experienceProfiles: {
      campaigns: 'standard',
      analytics: 'commerce',
      onboarding: 'commerce',
    },
    recommendations: sitePresetRecommendation('retail'),
  }),
  hospitality: definition({
    presentation: {
      label: 'Hospitality',
      description: 'Hotels, venues, restaurants, and guest programs.',
      iconKey: 'hotel',
    },
    terminology: {
      memberSingular: 'supporter',
      memberPlural: 'supporters',
      rewardSingular: 'reward',
      rewardPlural: 'rewards',
      activitySingular: 'transaction',
      activityPlural: 'transactions',
    },
    navigationLabels: {
      cardholders: 'Supporters',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Analytics',
    },
    experienceProfiles: {
      campaigns: 'standard',
      analytics: 'commerce',
      onboarding: 'commerce',
    },
    recommendations: sitePresetRecommendation('hospitality'),
  }),
  membership: definition({
    presentation: {
      label: 'Membership',
      description: 'Clubs, associations, and member communities.',
      iconKey: 'users',
    },
    terminology: {
      memberSingular: 'supporter',
      memberPlural: 'supporters',
      rewardSingular: 'benefit',
      rewardPlural: 'benefits',
      activitySingular: 'transaction',
      activityPlural: 'transactions',
    },
    navigationLabels: {
      cardholders: 'Supporters',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Analytics',
    },
    experienceProfiles: {
      campaigns: 'community',
      analytics: 'community',
      onboarding: 'community',
    },
    recommendations: sitePresetRecommendation('membership'),
  }),
  nonprofit: definition({
    presentation: {
      label: 'Nonprofit',
      description: 'Donors, volunteers, supporters, and community causes.',
      iconKey: 'heart_handshake',
    },
    terminology: {
      memberSingular: 'supporter',
      memberPlural: 'supporters',
      rewardSingular: 'benefit',
      rewardPlural: 'benefits',
      activitySingular: 'gift',
      activityPlural: 'gifts',
    },
    navigationLabels: {
      cardholders: 'Supporters',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Reports',
    },
    experienceProfiles: {
      campaigns: 'giving',
      analytics: 'giving',
      onboarding: 'giving',
    },
    recommendations: sitePresetRecommendation('nonprofit'),
  }),
  celebrity: definition({
    presentation: {
      label: 'Celebrity',
      description: 'Creators, public figures, followers, and fan communities.',
      iconKey: 'star',
    },
    terminology: {
      memberSingular: 'follower',
      memberPlural: 'followers',
      rewardSingular: 'benefit',
      rewardPlural: 'benefits',
      activitySingular: 'purchase',
      activityPlural: 'purchases',
    },
    navigationLabels: {
      cardholders: 'Followers',
      campaigns: 'Drops',
      benefits: 'Benefits',
      analytics: 'Reports',
      site: 'Follower Page',
      card: 'Follower Card',
    },
    experienceProfiles: {
      campaigns: 'drops',
      analytics: 'commerce',
      onboarding: 'fandom',
    },
    recommendations: sitePresetRecommendation('celebrity'),
  }),
  church: definition({
    presentation: {
      label: 'Church',
      description: 'Congregations, ministries, givers, and faith communities.',
      iconKey: 'church',
    },
    terminology: {
      memberSingular: 'giver',
      memberPlural: 'givers',
      rewardSingular: 'benefit',
      rewardPlural: 'benefits',
      activitySingular: 'gift',
      activityPlural: 'gifts',
    },
    navigationLabels: {
      cardholders: 'Givers',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Reports',
      site: 'Branding',
      card: 'Cards',
    },
    experienceProfiles: {
      campaigns: 'giving',
      analytics: 'giving',
      onboarding: 'giving',
    },
    recommendations: sitePresetRecommendation('church'),
  }),
  school: definition({
    presentation: {
      label: 'School',
      description: 'Students, families, alumni, and education communities.',
      iconKey: 'graduation_cap',
    },
    terminology: {
      memberSingular: 'supporter',
      memberPlural: 'supporters',
      rewardSingular: 'benefit',
      rewardPlural: 'benefits',
      activitySingular: 'activity',
      activityPlural: 'activity',
    },
    navigationLabels: {
      cardholders: 'Supporters',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Reports',
      site: 'Enrollment Page',
      card: 'Supporter Card',
    },
    experienceProfiles: {
      campaigns: 'community',
      analytics: 'community',
      onboarding: 'community',
    },
    recommendations: sitePresetRecommendation('school'),
  }),
  sports_team: definition({
    presentation: {
      label: 'Sports Team',
      description: 'Fans, club members, teams, and booster communities.',
      iconKey: 'trophy',
    },
    terminology: {
      memberSingular: 'supporter',
      memberPlural: 'supporters',
      rewardSingular: 'benefit',
      rewardPlural: 'benefits',
      activitySingular: 'purchase',
      activityPlural: 'purchases',
    },
    navigationLabels: {
      cardholders: 'Supporters',
      campaigns: 'Campaigns',
      benefits: 'Benefits',
      analytics: 'Reports',
      site: 'Supporter Page',
      card: 'Supporter Card',
    },
    experienceProfiles: {
      campaigns: 'community',
      analytics: 'community',
      onboarding: 'fandom',
    },
    recommendations: sitePresetRecommendation('sports_team'),
  }),
} as const satisfies Record<string, VerticalDefinitionV1>;

export type InitialVerticalKey = keyof typeof initialVerticalDefinitions;

export const initialVerticalKeys = Object.keys(
  initialVerticalDefinitions
) as InitialVerticalKey[];
