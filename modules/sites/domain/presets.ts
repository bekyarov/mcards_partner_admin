import type {
  SectionInstance,
  SectionTypeKey,
  SiteDocument,
  SitePage,
  SitePageType,
  SiteTheme,
  SiteType,
} from './site-document';
import { requireValidSiteDocument } from './registry';

export type SitePreset = {
  key: string;
  version: 1;
  siteType: SiteType;
  name: string;
  description: string;
  status: 'active';
  pages: readonly PresetPage[];
};

export const distributorVerticalPresetKeys = {
  general: 'distributor_general',
  retail: 'distributor_retail',
  hospitality: 'distributor_hospitality',
  membership: 'distributor_membership',
  nonprofit: 'distributor_nonprofit',
  celebrity: 'distributor_celebrity',
  church: 'distributor_church',
  school: 'distributor_school',
  sports_team: 'distributor_sports_team',
} as const;

export type DistributorVerticalPresetKey =
  (typeof distributorVerticalPresetKeys)[keyof typeof distributorVerticalPresetKeys];

export function distributorSitePresetKeyForVertical(
  verticalKey: string
): DistributorVerticalPresetKey {
  return (
    distributorVerticalPresetKeys[
      verticalKey as keyof typeof distributorVerticalPresetKeys
    ] ?? distributorVerticalPresetKeys.general
  );
}

type PresetPage = {
  pageType: SitePageType;
  name: string;
  path: string;
  required: boolean;
  sections: readonly SectionTypeKey[];
};

const agencyPages: readonly PresetPage[] = [
  {
    pageType: 'home',
    name: 'Home',
    path: '/',
    required: true,
    sections: [
      'hero',
      'program_introduction',
      'how_it_works',
      'cta_banner',
    ],
  },
  {
    pageType: 'about',
    name: 'How it works',
    path: '/about',
    required: false,
    sections: [
      'hero',
      'program_introduction',
      'how_it_works',
      'cta_banner',
    ],
  },
  {
    pageType: 'faq',
    name: 'FAQ',
    path: '/faq',
    required: false,
    sections: ['hero', 'faq', 'contact_information', 'cta_banner'],
  },
  {
    pageType: 'signup',
    name: 'Application',
    path: '/apply',
    required: true,
    sections: ['hero', 'eligibility', 'faq', 'legal_disclosure'],
  },
  {
    pageType: 'contact',
    name: 'Contact',
    path: '/contact',
    required: false,
    sections: ['hero', 'contact_information', 'faq'],
  },
  {
    pageType: 'legal',
    name: 'Legal',
    path: '/legal',
    required: true,
    sections: ['legal_disclosure', 'rich_content', 'contact_information'],
  },
];

const distributorPages: readonly PresetPage[] = [
  {
    pageType: 'home',
    name: 'Home',
    path: '/',
    required: true,
    sections: [
      'hero',
      'card_showcase',
      'benefits_grid',
      'how_it_works',
      'rewards_perks',
      'cta_banner',
    ],
  },
  {
    pageType: 'card',
    name: 'Card',
    path: '/card',
    required: false,
    sections: [
      'hero',
      'card_showcase',
      'app_showcase',
      'eligibility',
      'faq',
      'cta_banner',
    ],
  },
  {
    pageType: 'benefits',
    name: 'Benefits',
    path: '/benefits',
    required: false,
    sections: [
      'hero',
      'benefits_grid',
      'rewards_perks',
      'community_impact',
      'cta_banner',
    ],
  },
  {
    pageType: 'about',
    name: 'About',
    path: '/about',
    required: false,
    sections: ['hero', 'program_introduction'],
  },
  {
    pageType: 'faq',
    name: 'FAQ',
    path: '/faq',
    required: false,
    sections: ['hero', 'faq', 'contact_information', 'cta_banner'],
  },
  {
    pageType: 'signup',
    name: 'Signup',
    path: '/sign-up',
    required: true,
    sections: [
      'hero',
      'eligibility',
      'benefits_grid',
      'faq',
      'legal_disclosure',
    ],
  },
  {
    pageType: 'contact',
    name: 'Contact',
    path: '/contact',
    required: false,
    sections: ['hero', 'contact_information', 'faq'],
  },
  {
    pageType: 'legal',
    name: 'Legal',
    path: '/legal',
    required: true,
    sections: ['legal_disclosure', 'rich_content', 'contact_information'],
  },
];

export const sitePresets = {
  agency_acquisition: {
    key: 'agency_acquisition',
    version: 1,
    siteType: 'agency',
    name: 'Agency acquisition',
    description: 'A complete organization-acquisition site for an Agency.',
    status: 'active',
    pages: agencyPages,
  },
  distributor_general: {
    key: 'distributor_general',
    version: 1,
    siteType: 'distributor',
    name: 'General card program',
    description: 'A complete public acquisition site for a Distributor.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_retail: {
    key: 'distributor_retail',
    version: 1,
    siteType: 'distributor',
    name: 'Retail rewards program',
    description:
      'A customer acquisition and loyalty site for retail Distributors.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_hospitality: {
    key: 'distributor_hospitality',
    version: 1,
    siteType: 'distributor',
    name: 'Hospitality rewards program',
    description:
      'A guest rewards and experience site for hospitality Distributors.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_membership: {
    key: 'distributor_membership',
    version: 1,
    siteType: 'distributor',
    name: 'Membership community program',
    description:
      'A member benefits and participation site for membership organizations.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_nonprofit: {
    key: 'distributor_nonprofit',
    version: 1,
    siteType: 'distributor',
    name: 'Nonprofit supporter program',
    description:
      'A giving, supporter, and community-impact site for nonprofits.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_celebrity: {
    key: 'distributor_celebrity',
    version: 1,
    siteType: 'distributor',
    name: 'Creator and celebrity community',
    description:
      'A follower rewards and exclusive-access site for public figures.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_church: {
    key: 'distributor_church',
    version: 1,
    siteType: 'distributor',
    name: 'Church ministry wallet',
    description:
      'A faith-community site for giving, rewards, and everyday spending.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_school: {
    key: 'distributor_school',
    version: 1,
    siteType: 'distributor',
    name: 'School supporter program',
    description:
      'A family, alumni, and school-community support site.',
    status: 'active',
    pages: distributorPages,
  },
  distributor_sports_team: {
    key: 'distributor_sports_team',
    version: 1,
    siteType: 'distributor',
    name: 'Sports supporter program',
    description:
      'A fan rewards and team-community support site.',
    status: 'active',
    pages: distributorPages,
  },
} as const satisfies Record<string, SitePreset>;

const defaultTheme: SiteTheme = {
  logos: {},
  colors: {
    primary: '#275EFE',
    secondary: '#17324D',
    accent: '#F2B84B',
    background: '#F7F8FA',
    surface: '#FFFFFF',
    elevatedSurface: '#FFFFFF',
    text: '#101826',
    mutedText: '#52606D',
    border: '#D8DEE6',
    success: '#147D64',
    warning: '#9A6700',
    danger: '#B42318',
  },
  typography: {
    headingFont: 'geist',
    bodyFont: 'geist',
    scale: 'default',
    headingWeight: 700,
    bodyWeight: 400,
  },
  shape: {
    radius: 'medium',
    buttonStyle: 'rounded',
    cardStyle: 'bordered',
  },
  spacing: { density: 'comfortable' },
};

const richText = (text: string) => ({
  schemaVersion: 1 as const,
  blocks: [
    {
      type: 'paragraph' as const,
      children: [{ type: 'text' as const, text, marks: [] }],
    },
  ],
});

export const defaultSiteSignupHandoffUrl =
  'https://www.mcards.com/getstarted';

type EditorialItem = {
  title: string;
  description: string;
};

type DistributorPresetProfile = {
  homeHeading: string;
  homeDescription: string;
  supportingPoints: readonly string[];
  introduction: {
    heading: string;
    body: string;
    highlights: readonly EditorialItem[];
  };
  card: {
    heading: string;
    description: string;
    features: readonly string[];
  };
  app: {
    heading: string;
    description: string;
    features: readonly EditorialItem[];
  };
  benefits: {
    heading: string;
    description: string;
    items: readonly EditorialItem[];
  };
  howItWorks: {
    heading: string;
    description: string;
    steps: readonly EditorialItem[];
  };
  eligibility: {
    heading: string;
    description: string;
    requirements: readonly string[];
  };
  rewards: {
    heading: string;
    description: string;
    items: readonly EditorialItem[];
  };
  impact: {
    heading: string;
    narrative: string;
    allocationDescription: string;
  };
  faq: {
    heading: string;
    introduction: string;
    items: readonly { question: string; answer: string }[];
  };
  cta: {
    heading: string;
    body: string;
  };
};

function communityProfile(input: {
  audience: string;
  community: string;
  program: string;
  activity: string;
  value: string;
  benefits: readonly EditorialItem[];
}): DistributorPresetProfile {
  return {
    homeHeading: `A card that brings ${input.community} together`,
    homeDescription: `${input.program} connects ${input.audience}, everyday activity, and meaningful benefits in one simple experience.`,
    supportingPoints: [
      `Designed for ${input.audience}`,
      `Connected to ${input.community}`,
      'Simple digital access',
      input.value,
    ],
    introduction: {
      heading: `One program for ${input.community}`,
      body: `Bring benefits, communications, participation, and program information together so ${input.audience} always know what is available and how to take part.`,
      highlights: input.benefits.slice(0, 4),
    },
    card: {
      heading: `The card for ${input.community}`,
      description: `A digital-first card that gives ${input.audience} a simple way to participate and access approved program benefits.`,
      features: [
        'Digital-first access',
        'Everyday convenience',
        'Program benefits',
        'Account controls',
        'Community connection',
      ],
    },
    app: {
      heading: 'Everything in one place',
      description: `The app keeps the card, benefits, updates, and ${input.activity} close at hand.`,
      features: [
        {
          title: 'Card and wallet',
          description: 'View the card and supported account experiences.',
        },
        {
          title: 'Benefits',
          description: 'Discover current rewards, offers, and opportunities.',
        },
        {
          title: 'Updates',
          description: `Stay connected to news from ${input.community}.`,
        },
        {
          title: 'Activity',
          description: `Review supported ${input.activity} in one place.`,
        },
      ],
    },
    benefits: {
      heading: `Benefits built for ${input.audience}`,
      description: `Useful features make it easier to participate in ${input.community} and receive more value from the program.`,
      items: input.benefits,
    },
    howItWorks: {
      heading: 'Simple from the start',
      description: 'Join, activate the card, and use the program in a few clear steps.',
      steps: [
        {
          title: 'Join the program',
          description: 'Complete the secure signup experience.',
        },
        {
          title: 'Activate your card',
          description: 'Follow the provided steps to access your digital card.',
        },
        {
          title: 'Explore your benefits',
          description: 'See the current program benefits and opportunities.',
        },
        {
          title: 'Stay connected',
          description: `Use the program as part of your relationship with ${input.community}.`,
        },
      ],
    },
    eligibility: {
      heading: 'Who can join',
      description: `The program is intended for eligible ${input.audience}. Final availability and terms are shown during secure signup.`,
      requirements: [
        `A relationship with ${input.community}`,
        'A valid email address and mobile number',
        'Completion of the secure signup requirements',
      ],
    },
    rewards: {
      heading: 'More value from participation',
      description: input.value,
      items: input.benefits.slice(0, 4),
    },
    impact: {
      heading: `Participation strengthens ${input.community}`,
      narrative: `Everyday participation can create more connection, more shared value, and more ways for ${input.community} to grow.`,
      allocationDescription:
        'Program value is shared according to the approved program rules and current terms.',
    },
    faq: {
      heading: 'Frequently asked questions',
      introduction: `The essentials about joining and using ${input.program}.`,
      items: [
        {
          question: 'Who is the program for?',
          answer: `The program is designed for eligible ${input.audience}. Review the secure signup flow for current requirements.`,
        },
        {
          question: 'How do I get started?',
          answer:
            'Choose the signup action, provide the requested information, and follow the activation steps you receive.',
        },
        {
          question: 'Where can I see current benefits?',
          answer:
            'Approved benefits and offers appear on this site and in supported app experiences. Availability may change.',
        },
        {
          question: 'Where can I get help?',
          answer: `Contact the ${input.community} program team through its usual support channel.`,
        },
      ],
    },
    cta: {
      heading: `Join ${input.community}`,
      body: `Take the next step and discover what ${input.program} can offer.`,
    },
  };
}

const distributorPresetProfiles: Record<
  DistributorVerticalPresetKey,
  DistributorPresetProfile
> = {
  distributor_general: communityProfile({
    audience: 'members',
    community: 'your community',
    program: 'the card program',
    activity: 'program activity',
    value: 'Benefits and experiences designed around your community.',
    benefits: [
      {
        title: 'Easy access',
        description: 'A clear, convenient way to participate.',
      },
      {
        title: 'Everyday benefits',
        description: 'Approved rewards and offers in one place.',
      },
      {
        title: 'Program updates',
        description: 'Stay informed about current opportunities.',
      },
      {
        title: 'Community connection',
        description: 'A shared experience built around your organization.',
      },
    ],
  }),
  distributor_retail: communityProfile({
    audience: 'customers',
    community: 'your favorite store',
    program: 'the customer rewards program',
    activity: 'purchases and rewards',
    value: 'Earn recognition and unlock more value from everyday shopping.',
    benefits: [
      {
        title: 'Everyday rewards',
        description: 'Receive value from eligible purchases.',
      },
      {
        title: 'Member-only offers',
        description: 'Access approved promotions and special opportunities.',
      },
      {
        title: 'Simpler checkout',
        description: 'Keep the card and supported account tools close at hand.',
      },
      {
        title: 'Loyalty in one place',
        description: 'Follow benefits, offers, and activity with less friction.',
      },
    ],
  }),
  distributor_hospitality: communityProfile({
    audience: 'guests',
    community: 'your hospitality community',
    program: 'the guest rewards program',
    activity: 'stays, visits, and rewards',
    value: 'Make every visit more connected, rewarding, and memorable.',
    benefits: [
      {
        title: 'Guest recognition',
        description: 'A consistent program experience across eligible visits.',
      },
      {
        title: 'Preferred experiences',
        description: 'Discover approved offers, events, and upgrades.',
      },
      {
        title: 'Convenient access',
        description: 'Keep program information and benefits in one place.',
      },
      {
        title: 'Rewards that travel',
        description: 'Stay connected before, during, and after each visit.',
      },
    ],
  }),
  distributor_membership: communityProfile({
    audience: 'members',
    community: 'your member community',
    program: 'the membership card program',
    activity: 'membership activity',
    value: 'Turn membership into a more useful, connected everyday experience.',
    benefits: [
      {
        title: 'Member identity',
        description: 'A clear digital connection to your organization.',
      },
      {
        title: 'Member benefits',
        description: 'Access approved services, offers, and opportunities.',
      },
      {
        title: 'Events and updates',
        description: 'Stay informed and take part in community activity.',
      },
      {
        title: 'Everyday participation',
        description: 'Keep membership useful beyond a single event or visit.',
      },
    ],
  }),
  distributor_nonprofit: communityProfile({
    audience: 'supporters',
    community: 'your cause',
    program: 'the supporter card program',
    activity: 'giving and impact activity',
    value: 'Make support easier to sustain and community impact easier to see.',
    benefits: [
      {
        title: 'Everyday giving',
        description: 'Use supported tools to make generosity more consistent.',
      },
      {
        title: 'Campaign connection',
        description: 'Discover current causes, funds, and opportunities.',
      },
      {
        title: 'Supporter rewards',
        description: 'Access approved benefits from the partner community.',
      },
      {
        title: 'Visible impact',
        description: 'Stay connected to the outcomes your support enables.',
      },
    ],
  }),
  distributor_celebrity: communityProfile({
    audience: 'followers',
    community: 'your fan community',
    program: 'the follower card program',
    activity: 'purchases, drops, and rewards',
    value: 'Get closer to the moments, releases, and experiences you care about.',
    benefits: [
      {
        title: 'Exclusive access',
        description: 'Discover approved drops and member-only opportunities.',
      },
      {
        title: 'Follower rewards',
        description: 'Receive value from eligible participation.',
      },
      {
        title: 'Direct updates',
        description: 'Stay close to new releases, events, and announcements.',
      },
      {
        title: 'Community experiences',
        description: 'Take part in moments designed for the fan community.',
      },
    ],
  }),
  distributor_church: {
    homeHeading: 'One card. One community. One mission.',
    homeDescription:
      'Empowering communities of faith through one experience for giving, rewards, and everyday spending—built to create financial freedom and give back with every transaction.',
    supportingPoints: [
      'Keep your existing bank',
      'Link an existing debit card',
      'Keep current rewards',
      'Free for members',
    ],
    introduction: {
      heading: 'An operating system for communities of faith',
      body:
        'Bring giving, community, rewards, and reporting into one connected experience with clear tools for members and complete visibility for ministry leaders.',
      highlights: [
        {
          title: 'Financial management',
          description: 'Donations, tithes, banking, and funds in one ledger.',
        },
        {
          title: 'Community management',
          description: 'Events, communications, and volunteers together.',
        },
        {
          title: 'Rewards management',
          description: 'Benefits, sponsors, and revenue sharing built in.',
        },
        {
          title: 'Business intelligence',
          description: 'Reporting, analytics, and growth at a glance.',
        },
      ],
    },
    card: {
      heading: 'The community rewards card that gives back',
      description:
        'A digital card linked to the bank account members already have. No bank switching required.',
      features: [
        'Keep your checking and savings accounts',
        'Keep your debit card and banking relationships',
        'Keep your current rewards',
        'Add enhanced rewards and community benefits',
        'Access giving tools and security controls',
        'Help generate revenue for your church',
      ],
    },
    app: {
      heading: 'Everything members need in one place',
      description:
        'One app for faith, finances, and community—from one-touch giving to everyday rewards and church updates.',
      features: [
        {
          title: 'RoundUp Giving',
          description: 'Round purchases and donate the change.',
        },
        {
          title: 'AutoTithing',
          description: 'Create an automated percentage or recurring giving rule.',
        },
        {
          title: 'Donations',
          description: 'Give in one touch and support current funds or campaigns.',
        },
        {
          title: 'Rewards Wallet',
          description: 'Track approved rewards and community benefits.',
        },
        {
          title: 'Community Events',
          description: 'Stay connected to church activities.',
        },
        {
          title: 'Pastor Communications',
          description: 'Receive updates directly from church leadership.',
        },
        {
          title: 'Prayer Requests',
          description: 'Engage with the needs of your faith community.',
        },
        {
          title: 'Card Controls',
          description: 'Manage supported security and spending controls.',
        },
      ],
    },
    benefits: {
      heading: 'Faith, finances, and community working together',
      description:
        'A connected set of tools makes generosity simpler, rewards more useful, and participation more visible.',
      items: [
        {
          title: 'RoundUp Giving',
          description:
            'Turn small change from everyday purchases into consistent community impact.',
        },
        {
          title: 'AutoTithing',
          description:
            'Create a giving rule by income, everyday spending, or a fixed recurring amount.',
        },
        {
          title: 'One-touch donations',
          description:
            'Support general giving, missions, youth, outreach, building projects, and campaigns.',
        },
        {
          title: 'Community rewards',
          description:
            'Earn approved rewards through everyday spending, sponsors, partners, volunteering, and participation.',
        },
        {
          title: 'Church events and updates',
          description:
            'Keep activities and leadership communications close at hand.',
        },
        {
          title: 'Transparent stewardship',
          description:
            'Help members and leaders understand funds, campaigns, and collective impact.',
        },
      ],
    },
    howItWorks: {
      heading: 'Simple. Powerful. Seamless.',
      description:
        'Members keep the financial relationships they already use while adding giving, rewards, and community connection.',
      steps: [
        {
          title: 'Download the app',
          description: 'Members get the supported community app experience.',
        },
        {
          title: 'Link an existing bank',
          description: 'Connect the eligible account they already use.',
        },
        {
          title: 'Activate the community card',
          description: 'Start with supported digital access.',
        },
        {
          title: 'Let every transaction give back',
          description:
            'Create rewards for members and shared value for the church and community.',
        },
        {
          title: 'Grow the whole community',
          description:
            'One transaction can support members, ministry, sponsors, and local businesses.',
        },
      ],
    },
    eligibility: {
      heading: 'Keep your bank. Add the power of your church community.',
      description:
        'Members join with a code or invitation from their church, then complete the current secure eligibility and account-linking steps.',
      requirements: [
        'An invitation or community code from your church',
        'An eligible existing bank account or debit card',
        'A valid email address and mobile number',
        'Completion of the secure signup requirements',
      ],
    },
    rewards: {
      heading: 'A faith-based rewards network',
      description:
        'Earn through eligible everyday spending, church sponsors, community businesses, faith-based partners, volunteering, and participation.',
      items: [
        {
          title: 'RoundUp Giving',
          description: 'Small change can build consistent collective impact.',
        },
        {
          title: 'AutoTithing',
          description: 'Faithful giving made simple and repeatable.',
        },
        {
          title: 'Rewards and benefits',
          description:
            'Redeem approved rewards for products, services, events, activities, and community experiences.',
        },
        {
          title: 'Dedicated funds',
          description:
            'Direct giving toward general ministry, missions, youth, outreach, building projects, or special campaigns.',
        },
      ],
    },
    impact: {
      heading: 'Every purchase can create community impact',
      narrative:
        'Member activity can generate rewards, return shared value to the church, help community programs grow, and create more reasons to participate—a self-reinforcing cycle of giving, rewards, and shared prosperity.',
      allocationDescription:
        'Where enabled by the approved program terms, a portion of program value can flow back to the church and support its ministry and community programs.',
    },
    faq: {
      heading: 'Questions about your church card',
      introduction:
        'Learn how members can join, keep their existing bank, give, earn rewards, and support their church.',
      items: [
        {
          question: 'Do I need to switch banks?',
          answer:
            'No bank switch is intended. Eligible members connect a supported account they already use and keep their existing banking relationships.',
        },
        {
          question: 'How does RoundUp Giving work?',
          answer:
            'Where enabled, eligible purchases are rounded to the next whole amount and the difference is directed to the giving option you select.',
        },
        {
          question: 'What is AutoTithing?',
          answer:
            'AutoTithing lets members create an approved recurring giving rule, such as a percentage, a spending-based rule, or a fixed amount.',
        },
        {
          question: 'How does the card help my church?',
          answer:
            'Where enabled by current program terms, eligible card activity can generate shared value that supports the church and its community programs.',
        },
        {
          question: 'What can I do in the app?',
          answer:
            'Supported experiences can include donations, tithing, rewards, events, leadership updates, prayer requests, activity, and card controls.',
        },
        {
          question: 'How do I join?',
          answer:
            'Use the invitation or community code provided by your church, then complete the secure signup steps.',
        },
      ],
    },
    cta: {
      heading: 'One community. One platform. Unlimited potential.',
      body:
        'Make giving easier, rewards better, and community participation stronger. Every transaction matters, every member participates, and the whole community can benefit.',
    },
  },
  distributor_school: communityProfile({
    audience: 'students, families, and alumni',
    community: 'your school community',
    program: 'the school supporter card program',
    activity: 'school support and rewards',
    value: 'Turn everyday participation into stronger support for education.',
    benefits: [
      {
        title: 'Everyday school support',
        description: 'Create more ways to contribute to school priorities.',
      },
      {
        title: 'Family benefits',
        description: 'Access approved rewards and community offers.',
      },
      {
        title: 'Events and updates',
        description: 'Stay connected to activities and announcements.',
      },
      {
        title: 'Visible impact',
        description: 'See how participation can strengthen school programs.',
      },
    ],
  }),
  distributor_sports_team: communityProfile({
    audience: 'fans and supporters',
    community: 'your team community',
    program: 'the team supporter card program',
    activity: 'purchases, events, and rewards',
    value: 'Bring team pride into everyday spending, rewards, and fan experiences.',
    benefits: [
      {
        title: 'Fan rewards',
        description: 'Receive value from eligible everyday participation.',
      },
      {
        title: 'Exclusive experiences',
        description: 'Discover approved events, offers, and opportunities.',
      },
      {
        title: 'Team connection',
        description: 'Keep news, campaigns, and activities close at hand.',
      },
      {
        title: 'Community support',
        description: 'Help create shared value for the team community.',
      },
    ],
  }),
};

type DefaultSectionContext = {
  organizationName?: string;
  pageType?: SitePageType;
  signupHandoffUrl?: string;
  presetKey?: string;
};

function pageHeroContent(
  siteType: SiteType,
  pageType: SitePageType | undefined,
  organizationName: string,
  distributorProfile: DistributorPresetProfile
) {
  const agencyContent: Partial<
    Record<SitePageType, { heading: string; description: string }>
  > = {
    home: {
      heading: `Grow with a card program built for ${organizationName}`,
      description:
        'Launch a branded card program with a supported path from application to public launch.',
    },
    about: {
      heading: 'A clear path from application to launch',
      description:
        'Learn how planning, setup, launch, and ongoing support come together for your organization.',
    },
    faq: {
      heading: 'Questions about launching your program',
      description:
        'Review the essentials about eligibility, setup, timing, and the application process.',
    },
    signup: {
      heading: 'Start your card program application',
      description:
        'Review the program information and continue to the secure application experience when you are ready.',
    },
    contact: {
      heading: 'Talk with the program team',
      description:
        'Find the right next step for questions about the program or your application.',
    },
  };
  const distributorContent: Partial<
    Record<SitePageType, { heading: string; description: string }>
  > = {
    home: {
      heading: distributorProfile.homeHeading,
      description: distributorProfile.homeDescription,
    },
    card: {
      heading: distributorProfile.card.heading,
      description: distributorProfile.card.description,
    },
    benefits: {
      heading: distributorProfile.benefits.heading,
      description: distributorProfile.benefits.description,
    },
    about: {
      heading: distributorProfile.introduction.heading,
      description: distributorProfile.introduction.body,
    },
    faq: {
      heading: distributorProfile.faq.heading,
      description: distributorProfile.faq.introduction,
    },
    signup: {
      heading: `Join ${organizationName}`,
      description:
        'Review the program information and continue to the secure signup experience when you are ready.',
    },
    contact: {
      heading: `Get support from ${organizationName}`,
      description:
        'Find guidance for questions about the program, signup, or your next step.',
    },
  };
  return (
    (siteType === 'agency' ? agencyContent : distributorContent)[
      pageType ?? 'home'
    ] ?? {
      heading:
        siteType === 'agency'
          ? `Build a card program with ${organizationName}`
          : `A card for the ${organizationName} community`,
      description:
        'Discover the program, understand what to expect, and take the next step when you are ready.',
    }
  );
}

function defaultSectionContent(
  type: SectionTypeKey,
  id: () => string,
  siteType: SiteType,
  context: DefaultSectionContext = {}
): Record<string, unknown> {
  const organizationName =
    context.organizationName?.trim() ||
    (siteType === 'agency' ? 'your organization' : 'your community');
  const isSignupPage = context.pageType === 'signup';
  const distributorPresetKey =
    context.presetKey &&
    context.presetKey in distributorPresetProfiles
      ? (context.presetKey as DistributorVerticalPresetKey)
      : distributorVerticalPresetKeys.general;
  const distributorProfile =
    distributorPresetProfiles[distributorPresetKey];
  const primaryAction = {
    id: id(),
    label: isSignupPage
      ? 'Continue securely'
      : siteType === 'agency'
        ? 'Apply now'
        : 'Sign up',
    destination: isSignupPage
      ? {
          type: 'external',
          url:
            context.signupHandoffUrl ??
            defaultSiteSignupHandoffUrl,
        }
      : { type: 'action', action: 'signup' },
    style: 'primary',
  };
  const hero = pageHeroContent(
    siteType,
    context.pageType,
    organizationName,
    distributorProfile
  );
  switch (type) {
    case 'hero':
      return {
        heading: hero.heading,
        description: hero.description,
        supportingPoints:
          siteType === 'distributor' && context.pageType === 'home'
            ? distributorProfile.supportingPoints.map((text) => ({
                id: id(),
                text,
              }))
            : [],
        primaryCta: primaryAction,
      };
    case 'program_introduction':
      return {
        heading:
          siteType === 'distributor'
            ? distributorProfile.introduction.heading
            : 'A program designed around your organization',
        body: {
          mode: 'local',
          value: richText(
            siteType === 'distributor'
              ? distributorProfile.introduction.body
              : `${organizationName} brings program information, benefits, and next steps together in one clear experience.`
          ),
        },
        highlights:
          siteType === 'distributor'
            ? distributorProfile.introduction.highlights.map((highlight) => ({
                id: id(),
                ...highlight,
              }))
            : [],
      };
    case 'card_showcase':
      return {
        heading:
          siteType === 'distributor'
            ? distributorProfile.card.heading
            : 'Meet your card',
        description:
          siteType === 'distributor'
            ? distributorProfile.card.description
            : 'A simple way to access the benefits of the program.',
        featureLabels:
          siteType === 'distributor'
            ? distributorProfile.card.features.map((label) => ({
                id: id(),
                label,
              }))
            : [],
      };
    case 'app_showcase':
      return {
        heading: distributorProfile.app.heading,
        description: distributorProfile.app.description,
        features: distributorProfile.app.features.map((feature) => ({
          id: id(),
          ...feature,
        })),
        screenshots: [],
        appStoreLinks: [],
      };
    case 'benefits_grid':
      return {
        heading: distributorProfile.benefits.heading,
        description: distributorProfile.benefits.description,
        items: {
          mode: 'local',
          value: distributorProfile.benefits.items.map((item) => ({
            id: id(),
            ...item,
          })),
        },
      };
    case 'how_it_works':
      return {
        heading:
          siteType === 'distributor'
            ? distributorProfile.howItWorks.heading
            : 'How it works',
        description:
          siteType === 'distributor'
            ? distributorProfile.howItWorks.description
            : undefined,
        steps:
          siteType === 'distributor'
            ? distributorProfile.howItWorks.steps.map((step) => ({
                id: id(),
                ...step,
              }))
            : [
                {
                  id: id(),
                  title: 'Learn',
                  description: 'Review the program and eligibility.',
                },
                {
                  id: id(),
                  title: 'Apply',
                  description:
                    'Submit through the approved application or signup flow.',
                },
                {
                  id: id(),
                  title: 'Get started',
                  description:
                    'Follow the next steps provided after submission.',
                },
              ],
      };
    case 'eligibility':
      return {
        heading:
          siteType === 'distributor'
            ? distributorProfile.eligibility.heading
            : 'Eligibility',
        description:
          siteType === 'distributor'
            ? distributorProfile.eligibility.description
            : undefined,
        requirements:
          siteType === 'distributor'
            ? distributorProfile.eligibility.requirements.map((text) => ({
                id: id(),
                text,
              }))
            : [],
        exclusions: [],
      };
    case 'rewards_perks':
      return {
        heading: distributorProfile.rewards.heading,
        description: distributorProfile.rewards.description,
        manualFallback: distributorProfile.rewards.items.map((item) => ({
          id: id(),
          ...item,
        })),
        unavailableMessage: 'Current benefits will be shared here.',
      };
    case 'community_impact':
      return {
        heading: distributorProfile.impact.heading,
        narrative: richText(
          distributorProfile.impact.narrative
        ),
        allocationDescription:
          distributorProfile.impact.allocationDescription,
        manualMetrics: [],
      };
    case 'statistics_proof':
      return {
        heading: 'Built for meaningful outcomes',
        items: [
          {
            id: id(),
            value: '1',
            label: 'connected program',
            sourceLabel: 'Program information',
            asOfDate: '2026-07-29',
          },
        ],
      };
    case 'testimonials':
      return {
        heading: 'What participants say',
        items: {
          mode: 'local',
          value: [
            {
              id: id(),
              quote:
                'We are committed to making program information and next steps clear for our community.',
              author: `${organizationName} program team`,
              consentReference: 'organization-editorial-statement-v1',
            },
          ],
        },
      };
    case 'logo_strip':
      return { heading: 'Trusted by organizations', logos: [] };
    case 'faq':
      return {
        heading:
          siteType === 'distributor'
            ? distributorProfile.faq.heading
            : 'Frequently asked questions',
        introduction:
          siteType === 'distributor'
            ? distributorProfile.faq.introduction
            : undefined,
        items: {
          mode: 'local',
          value:
            siteType === 'distributor'
              ? distributorProfile.faq.items.map((item) => ({
                  id: id(),
                  question: item.question,
                  answer: richText(item.answer),
                }))
              : [
                  {
                    id: id(),
                    question: 'Who is this program for?',
                    answer: richText(
                      'The program is intended for people who meet the eligibility requirements shown during the secure signup process. Review those steps for the most current criteria.'
                    ),
                  },
                ],
        },
      };
    case 'signup_form':
      return {
        heading: siteType === 'agency' ? 'Apply to launch' : 'Sign up',
        submitLabel: 'Continue',
        successHeading: 'Thank you',
        successMessage: 'Your information has been received.',
      };
    case 'lead_contact_form':
      return {
        heading: 'Contact us',
        submitLabel: 'Send message',
        successMessage: 'Thank you. We will be in touch.',
      };
    case 'cta_banner':
      return {
        heading:
          siteType === 'agency'
            ? 'Ready to get started?'
            : distributorProfile.cta.heading,
        body:
          siteType === 'distributor'
            ? distributorProfile.cta.body
            : undefined,
        primaryCta: primaryAction,
      };
    case 'rich_content':
      return {
        content: {
          mode: 'local',
          value: richText(
            `This site provides general information about the ${organizationName} card program. Program availability, features, and benefits may change over time.`
          ),
        },
      };
    case 'media_text':
      return {
        heading: 'Our story',
        body: richText('Tell the organization story here.'),
        media: {
          asset: {
            assetId: '00000000-0000-4000-8000-000000000001',
            alt: `${organizationName} program story`,
          },
        },
        mediaPlacement: 'left',
      };
    case 'contact_information':
      return {
        heading: 'Contact information',
        profile: {
          mode: 'local',
          value: {
            address:
              'For program questions, contact your organization or program administrator through your usual support channel.',
          },
        },
      };
    case 'legal_disclosure':
      return {
        document: {
          mode: 'local',
          value: {
            title: 'Program information notice',
            body: richText(
              `This website provides general information about the ${organizationName} card program. Availability, eligibility, benefits, fees, and terms may change. Any application is subject to the terms presented during the secure application process.`
            ),
            documentVersion: 'starter-1',
            effectiveDate: new Date().toISOString().slice(0, 10),
          },
        },
      };
  }
}

function defaultVariant(type: SectionTypeKey) {
  const variants: Record<SectionTypeKey, string> = {
    hero: 'split',
    program_introduction: 'contained',
    card_showcase: 'angled',
    app_showcase: 'phone',
    benefits_grid: 'cards',
    how_it_works: 'steps',
    eligibility: 'checklist',
    rewards_perks: 'cards',
    community_impact: 'story',
    statistics_proof: 'strip',
    testimonials: 'cards',
    logo_strip: 'strip',
    faq: 'accordion',
    signup_form: 'card',
    lead_contact_form: 'card',
    cta_banner: 'contained',
    rich_content: 'article',
    media_text: 'split',
    contact_information: 'card',
    legal_disclosure: 'document',
  };
  return variants[type];
}

export function createDefaultSiteSection(
  type: SectionTypeKey,
  siteType: SiteType,
  idFactory: () => string = () => crypto.randomUUID(),
  context: DefaultSectionContext = {}
): SectionInstance {
  return {
    id: idFactory(),
    type,
    definitionVersion: 1,
    variant: defaultVariant(type),
    enabled: true,
    content: defaultSectionContent(type, idFactory, siteType, context),
    appearance: {
      tone: 'default',
      width: 'contained',
      spacing: 'normal',
      alignment: 'left',
    },
  };
}

export function materializeSitePreset(
  preset: SitePreset,
  input: {
    organizationName: string;
    idFactory?: () => string;
    signupHandoffUrl?: string;
  }
): SiteDocument {
  const id = input.idFactory ?? (() => crypto.randomUUID());
  const pages: SitePage[] = preset.pages.map((page): SitePage => {
    const pageId = id();
    return {
      id: pageId,
      pageType: page.pageType,
      name: page.name,
      path: page.path,
      enabled: true,
      includeInNavigation: page.pageType !== 'legal',
      navigationLabel: page.name,
      seo: {
        title:
          page.pageType === 'home'
            ? input.organizationName
            : `${page.name} | ${input.organizationName}`,
        description: `${page.name} information from ${input.organizationName}.`,
        indexable: true,
      },
      sections: page.sections.map(
        (type): SectionInstance =>
          createDefaultSiteSection(type, preset.siteType, id, {
            organizationName: input.organizationName,
            pageType: page.pageType,
            signupHandoffUrl: input.signupHandoffUrl,
            presetKey: preset.key,
          })
      ),
    };
  });
  const legalPage = pages.find(({ pageType }) => pageType === 'legal')!;
  const navigation = pages
    .filter(({ includeInNavigation }) => includeInNavigation)
    .map((page) => ({
      id: id(),
      label: page.navigationLabel ?? page.name,
      destination: { type: 'page' as const, pageId: page.id },
    }));
  const document: SiteDocument = {
    schemaVersion: 1,
    theme: defaultTheme,
    navigation,
    seo: {
      titleTemplate: `%s | ${input.organizationName}`,
      defaultDescription: `Public information from ${input.organizationName}.`,
    },
    pages,
    footer: {
      navigation: [],
      legalPageIds: [legalPage.id],
      attribution: 'Powered by mCards',
      copyrightText: `© ${new Date().getUTCFullYear()} ${input.organizationName}`,
    },
    fieldOwnership: [],
  };
  return requireValidSiteDocument(preset.siteType, document);
}
