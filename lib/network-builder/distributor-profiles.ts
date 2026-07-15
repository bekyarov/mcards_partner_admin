import type { AdminIcon } from "@/components/admin/admin-frame";
import type { DistributorType } from "@/lib/network-builder/types";

export type DistributorEngagementModule = {
  key: "campaigns" | "perks" | "messages";
  label: string;
  description: string;
  icon: AdminIcon;
};

export type DistributorVerticalProfile = {
  type: DistributorType;
  label: string;
  memberSingular: string;
  memberPlural: string;
  transactionSingular: string;
  transactionPlural: string;
  cardLabel: string;
  landingLabel: string;
  analyticsLabel: string;
  engagementSectionLabel: string;
  campaignLabel: string;
  perksLabel: string;
  messagesLabel: string;
  engagementModules: DistributorEngagementModule[];
};

const defaultModules: DistributorEngagementModule[] = [
  {
    key: "campaigns",
    label: "Campaigns",
    description: "Target supporters with activation and growth campaigns.",
    icon: "campaigns",
  },
  {
    key: "perks",
    label: "Benefits",
    description: "Configure supporter-facing benefits and offers.",
    icon: "perks",
  },
  {
    key: "messages",
    label: "Messages",
    description: "Send email, app, and push messages to supporters.",
    icon: "messages",
  },
];

const defaultProfile: DistributorVerticalProfile = {
  type: "retail",
  label: "Retail",
  memberSingular: "supporter",
  memberPlural: "supporters",
  transactionSingular: "transaction",
  transactionPlural: "transactions",
  cardLabel: "Card",
  landingLabel: "Landing Page",
  analyticsLabel: "Analytics",
  engagementSectionLabel: "Supporter engagement",
  campaignLabel: "Campaigns",
  perksLabel: "Benefits",
  messagesLabel: "Messages",
  engagementModules: defaultModules,
};

export const distributorVerticalProfiles: Record<DistributorType, DistributorVerticalProfile> = {
  retail: {
    ...defaultProfile,
    memberSingular: "customer",
    memberPlural: "customers",
  },
  hospitality: {
    ...defaultProfile,
    type: "hospitality",
    label: "Hospitality",
    campaignLabel: "Campaigns",
    perksLabel: "Benefits",
    messagesLabel: "Messages",
  },
  membership: {
    ...defaultProfile,
    type: "membership",
    label: "Membership",
  },
  nonprofit: {
    ...defaultProfile,
    type: "nonprofit",
    label: "Nonprofit",
    memberSingular: "supporter",
    memberPlural: "supporters",
    transactionSingular: "gift",
    transactionPlural: "gifts",
    campaignLabel: "Campaigns",
    perksLabel: "Benefits",
  },
  celebrity: {
    ...defaultProfile,
    type: "celebrity",
    label: "Celebrity",
    memberSingular: "follower",
    memberPlural: "followers",
    transactionSingular: "purchase",
    transactionPlural: "purchases",
    cardLabel: "Follower Card",
    landingLabel: "Follower Page",
    analyticsLabel: "Reports",
    engagementSectionLabel: "Follower engagement",
    campaignLabel: "Drops",
    perksLabel: "Benefits",
    messagesLabel: "Messages",
  },
  church: {
    ...defaultProfile,
    type: "church",
    label: "Church",
    memberSingular: "giver",
    memberPlural: "givers",
    transactionSingular: "gift",
    transactionPlural: "gifts",
    cardLabel: "Cards",
    landingLabel: "Branding",
    analyticsLabel: "Reports",
    engagementSectionLabel: "Giving engagement",
    campaignLabel: "Campaigns",
    perksLabel: "Benefits",
    messagesLabel: "Messages",
    engagementModules: [
      {
        key: "campaigns",
        label: "Campaigns",
        description: "Run giving campaigns and seasonal appeals.",
        icon: "campaigns",
      },
      {
        key: "perks",
        label: "Benefits",
        description: "Configure giver-facing benefits and offers.",
        icon: "perks",
      },
      {
        key: "messages",
        label: "Messages",
        description: "Send giver updates, receipts, and campaign reminders.",
        icon: "messages",
      },
    ],
  },
  school: {
    ...defaultProfile,
    type: "school",
    label: "School",
    transactionSingular: "activity",
    transactionPlural: "activity",
    cardLabel: "Supporter Card",
    landingLabel: "Enrollment Page",
    analyticsLabel: "Reports",
    engagementSectionLabel: "Supporter engagement",
    campaignLabel: "Campaigns",
    perksLabel: "Benefits",
    messagesLabel: "Messages",
  },
  sports_team: {
    ...defaultProfile,
    type: "sports_team",
    label: "Sports Team",
    memberSingular: "supporter",
    memberPlural: "supporters",
    transactionSingular: "purchase",
    transactionPlural: "purchases",
    cardLabel: "Supporter Card",
    landingLabel: "Supporter Page",
    analyticsLabel: "Reports",
    engagementSectionLabel: "Supporter engagement",
    campaignLabel: "Campaigns",
    perksLabel: "Benefits",
    messagesLabel: "Messages",
  },
};

export function getDistributorVerticalProfile(type: DistributorType): DistributorVerticalProfile {
  return distributorVerticalProfiles[type] ?? defaultProfile;
}
