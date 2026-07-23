import type {
  AppConfig,
  Application,
  AuditEvent,
  CardProduct,
  Cardholder,
  Distributor,
  FeatureEntitlement,
  Invitation,
  Merchant,
  Network,
  Transaction,
} from "./types";

export const network: Network = {
  id: "network-mcards",
  name: "mCards Partner Network",
  slug: "mcards",
  brand: {
    primary: "#17324d",
    secondary: "#2f7a78",
    accent: "#f2b84b",
    ink: "#15171a",
    surface: "#f7faf8",
  },
  landing: {
    siteType: "partner",
    audience: "Organizations and distributors launching branded card networks",
    goal: "Convert qualified organizations into network applications and onboarding starts",
    eyebrow: "Partner Program",
    title: "Launch card networks for every distributor you support",
    description:
      "mCards gives partners a managed way to provision branded card programs, distributor portals, and mobile supporter experiences.",
    ctaLabel: "Start a distributor network",
    heroImage:
      "https://images.unsplash.com/photo-1556745757-8d76bdb6984b?auto=format&fit=crop&w=1400&q=80",
    sections: [
      {
        title: "Govern the network",
        body: "Review applications, provision distributors, moderate activity, and keep each brand aligned with the program.",
      },
      {
        title: "Let distributors launch fast",
        body: "Each distributor gets a guided admin portal, public cardholder landing page, and app-ready card configuration.",
      },
    ],
  },
  stats: {
    distributors: 18,
    activeCardholders: 42680,
    monthlyTransactions: 318400,
    pendingApplications: 7,
  },
};

export const distributors: Distributor[] = [
  {
    id: "dist-nova",
    networkId: network.id,
    name: "Nova Market Co.",
    slug: "nova-market",
    status: "active",
    type: "school",
    ownerEmail: "owner@novamarket.example",
    brand: {
      primary: "#1e3a5f",
      secondary: "#1f8a70",
      accent: "#f6c453",
      ink: "#102027",
      surface: "#f4fbf8",
    },
    createdAt: "2026-05-12",
  },
  {
    id: "dist-lumen",
    networkId: network.id,
    name: "Lumen Fitness",
    slug: "lumen-fitness",
    status: "invited",
    type: "sports_team",
    ownerEmail: "ops@lumenfit.example",
    brand: {
      primary: "#202124",
      secondary: "#5b7cfa",
      accent: "#b6e36a",
      ink: "#111318",
      surface: "#f6f8ff",
    },
    createdAt: "2026-06-05",
  },
  {
    id: "dist-harbor",
    networkId: network.id,
    name: "Destiny Church",
    slug: "destiny-church",
    status: "pending_review",
    type: "church",
    ownerEmail: "admin@destinychurch.example",
    brand: {
      primary: "#2c4251",
      secondary: "#d77a61",
      accent: "#ead2ac",
      ink: "#1f2529",
      surface: "#fff9f3",
    },
    createdAt: "2026-06-21",
  },
  {
    id: "dist-aria",
    networkId: network.id,
    name: "Aria Vale",
    slug: "aria-vale",
    status: "active",
    type: "celebrity",
    ownerEmail: "team@ariavale.example",
    brand: {
      primary: "#be185d",
      secondary: "#111827",
      accent: "#f9a8d4",
      ink: "#18181b",
      surface: "#fff1f7",
    },
    createdAt: "2026-06-24",
  },
  {
    id: "dist-river-city",
    networkId: network.id,
    name: "River City FC",
    slug: "river-city-fc",
    status: "active",
    type: "sports_team",
    ownerEmail: "ops@rivercityfc.example",
    brand: {
      primary: "#0f766e",
      secondary: "#0f172a",
      accent: "#facc15",
      ink: "#111827",
      surface: "#effcf9",
    },
    createdAt: "2026-06-26",
  },
  {
    id: "dist-home-depot",
    networkId: network.id,
    name: "Home Depot Card",
    slug: "home-depot-card",
    status: "active",
    type: "retail",
    ownerEmail: "cards@homedepot.example",
    brand: {
      primary: "#f96302",
      secondary: "#1f2937",
      accent: "#fbbf24",
      ink: "#111827",
      surface: "#fff7ed",
    },
    createdAt: "2026-06-27",
  },
  {
    id: "dist-brightpath",
    networkId: network.id,
    name: "BrightPath Foundation",
    slug: "brightpath-foundation",
    status: "pending_review",
    type: "nonprofit",
    ownerEmail: "hello@brightpath.example",
    brand: {
      primary: "#2563eb",
      secondary: "#134e4a",
      accent: "#86efac",
      ink: "#111827",
      surface: "#eff6ff",
    },
    createdAt: "2026-06-28",
  },
];

export const cards: CardProduct[] = [
  {
    id: "card-nova",
    distributorId: "dist-nova",
    name: "Nova Rewards Card",
    design: {
      label: "Nova Rewards",
      numberPreview: "4821  7710  9024",
      gradientFrom: "#1e3a5f",
      gradientTo: "#1f8a70",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Rewards expire 12 months after issue.",
      redemption: "Earn 3% back on eligible purchases.",
      notes: "Bonus campaigns can be configured monthly.",
    },
    publishedAt: "2026-05-18",
  },
  {
    id: "card-lumen",
    distributorId: "dist-lumen",
    name: "Lumen Supporter Pass",
    design: {
      label: "Lumen Pass",
      numberPreview: "7155  0488  2219",
      gradientFrom: "#202124",
      gradientTo: "#5b7cfa",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Supporter benefits renew monthly.",
      redemption: "Unlock class credits and partner rewards.",
      notes: "Requires active membership.",
    },
  },
  {
    id: "card-harbor",
    distributorId: "dist-harbor",
    name: "Harbor Dining Card",
    design: {
      label: "Harbor Dining",
      numberPreview: "5539  1182  6408",
      gradientFrom: "#2c4251",
      gradientTo: "#d77a61",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Dining credits expire after 90 days.",
      redemption: "Redeem toward tasting menus and events.",
      notes: "Pending network approval.",
    },
  },
  {
    id: "card-aria",
    distributorId: "dist-aria",
    name: "Aria Vale Supporter Card",
    design: {
      label: "Aria Supporter Pass",
      numberPreview: "6221  0407  1989",
      gradientFrom: "#be185d",
      gradientTo: "#111827",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Supporter perks refresh each campaign season.",
      redemption: "Unlock merch drops, early access, and experience rewards.",
      notes: "Limited drops can be configured monthly.",
    },
    publishedAt: "2026-06-25",
  },
  {
    id: "card-river-city",
    distributorId: "dist-river-city",
    name: "River City FC Supporter Card",
    design: {
      label: "River City FC",
      numberPreview: "7001  1998  2026",
      gradientFrom: "#0f766e",
      gradientTo: "#0f172a",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Game-day perks expire after each season.",
      redemption: "Earn rewards on tickets, merch, and partner purchases.",
      notes: "Match campaigns can be configured weekly.",
    },
    publishedAt: "2026-06-27",
  },
  {
    id: "card-home-depot",
    distributorId: "dist-home-depot",
    name: "Home Depot Pro Card",
    design: {
      label: "Home Depot Pro",
      numberPreview: "4900  1978  2026",
      gradientFrom: "#f96302",
      gradientTo: "#1f2937",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Rewards expire 12 months after issue.",
      redemption: "Earn project rewards on eligible purchases.",
      notes: "Contractor and DIY campaigns can be configured seasonally.",
    },
    publishedAt: "2026-06-28",
  },
  {
    id: "card-brightpath",
    distributorId: "dist-brightpath",
    name: "BrightPath Supporter Card",
    design: {
      label: "BrightPath",
      numberPreview: "5012  4458  9310",
      gradientFrom: "#2563eb",
      gradientTo: "#134e4a",
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Supporter benefits renew annually.",
      redemption: "Route rewards toward causes and giver campaigns.",
      notes: "Pending final program approval.",
    },
  },
];

export const appConfigs: AppConfig[] = distributors.map((distributor) => ({
  distributorId: distributor.id,
  theme: distributor.brand,
  landing: {
    siteType: "distributor",
    audience: "End users and supporters eligible for this distributor card",
    goal: "Convert visitors into signed-up cardholders",
    eyebrow: `${distributor.name} card program`,
    title: `Join ${distributor.name}'s supporter card`,
    description:
      "Sign up for a branded card experience with rewards, digital wallet access, and supporter-only updates.",
    ctaLabel: "Sign up",
    heroImage:
      "https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=1200&q=80",
    sections: [
      {
        title: "Instant digital access",
        body: "Create your account, receive your card, and keep it ready in the mobile app.",
      },
      {
        title: "Rewards that fit the brand",
        body: "Each offer, balance, and update is configured by the distributor you already know.",
      },
    ],
  },
  signupFields: ["name", "email", "phone"],
  walletAssets: {
    appleWallet: true,
    googleWallet: true,
  },
  publishedAt: distributor.status === "active" ? "2026-05-18" : undefined,
}));

export const featureCatalog: FeatureEntitlement[] = [
  {
    key: "wallet",
    label: "Apple / Google Wallet",
    description: "Generate wallet passes for issued cardholders.",
    category: "Cardholder app",
    entitled: true,
    enabled: true,
  },
  {
    key: "qr-checkout",
    label: "QR checkout",
    description: "Show QR codes on card detail screens.",
    category: "Transactions",
    entitled: true,
    enabled: true,
  },
  {
    key: "campaigns",
    label: "Campaign boosts",
    description: "Create timed reward campaigns for segments.",
    category: "Growth",
    entitled: true,
    enabled: false,
  },
  {
    key: "white-label-app",
    label: "White-label app",
    description: "Publish a single-distributor app build.",
    category: "App",
    entitled: false,
    enabled: false,
  },
];

export const applications: Application[] = [
  {
    id: "app-1",
    company: "Cedar Pharmacy Group",
    contact: "Maya Chen",
    desiredType: "retail",
    status: "new",
    submittedAt: "2026-06-25",
  },
  {
    id: "app-2",
    company: "Pavilion Supporters Club",
    contact: "Jon Bell",
    desiredType: "membership",
    status: "reviewing",
    submittedAt: "2026-06-23",
  },
];

const coreMerchants: Merchant[] = [
  { id: "merchant-nova-harbor", distributorId: "dist-nova", name: "Harbor Grocery", category: "grocery", location: "Central district" },
  { id: "merchant-nova-cafe", distributorId: "dist-nova", name: "Market Street Café", category: "food_and_beverage", location: "Market district" },
  { id: "merchant-nova-fuel", distributorId: "dist-nova", name: "Nova Fuel & Go", category: "services", location: "North district" },
  { id: "merchant-nova-green", distributorId: "dist-nova", name: "Green Basket", category: "grocery", location: "West district" },
  { id: "merchant-aria-venue", distributorId: "dist-aria", name: "The Venue Store", category: "retail", location: "Downtown" },
  { id: "merchant-aria-studio", distributorId: "dist-aria", name: "Studio Pop-Up", category: "retail", location: "Arts district" },
  { id: "merchant-aria-events", distributorId: "dist-aria", name: "Fan Club Events", category: "events", location: "Online & touring" },
  { id: "merchant-aria-lounge", distributorId: "dist-aria", name: "Backstage Lounge", category: "food_and_beverage", location: "Arena district" },
  { id: "merchant-river-concourse", distributorId: "dist-river-city", name: "Stadium Concourse", category: "food_and_beverage", location: "River City Stadium" },
  { id: "merchant-river-shop", distributorId: "dist-river-city", name: "Club Shop", category: "retail", location: "River City Stadium" },
  { id: "merchant-river-tickets", distributorId: "dist-river-city", name: "Ticket Office", category: "entertainment", location: "East gate" },
  { id: "merchant-river-grill", distributorId: "dist-river-city", name: "Riverside Grill", category: "food_and_beverage", location: "Waterfront" },
  { id: "merchant-home-north", distributorId: "dist-home-depot", name: "Northside Store", category: "retail", location: "North district" },
  { id: "merchant-home-rental", distributorId: "dist-home-depot", name: "Tool Rental Desk", category: "services", location: "Northside Store" },
  { id: "merchant-home-garden", distributorId: "dist-home-depot", name: "Garden Center", category: "retail", location: "West district" },
  { id: "merchant-home-pro", distributorId: "dist-home-depot", name: "Pro Services", category: "services", location: "Commercial district" },
  { id: "merchant-bright-giving", distributorId: "dist-brightpath", name: "Community Giving Hub", category: "donation", location: "Online" },
  { id: "merchant-bright-gala", distributorId: "dist-brightpath", name: "Annual Benefit Gala", category: "events", location: "Civic center" },
  { id: "merchant-bright-store", distributorId: "dist-brightpath", name: "Outreach Store", category: "retail", location: "Community center" },
  { id: "merchant-bright-cafe", distributorId: "dist-brightpath", name: "Partner Café", category: "food_and_beverage", location: "Community center" },
];

const generatedMerchantCategories: Merchant["category"][] = [
  "retail",
  "services",
  "grocery",
  "food_and_beverage",
];
const generatedMerchantNames = [
  "Neighborhood Store",
  "Tool Rental",
  "Garden Center",
  "Pro Desk",
];

const generatedHomeDepotMerchants: Merchant[] = Array.from(
  { length: 96 },
  (_, index) => {
    const sequence = index + 5;
    return {
      id: `merchant-home-generated-${String(sequence).padStart(3, "0")}`,
      distributorId: "dist-home-depot",
      name: `${generatedMerchantNames[index % generatedMerchantNames.length]} #${String(1000 + sequence)}`,
      category:
        generatedMerchantCategories[
          index % generatedMerchantCategories.length
        ],
      location: `Region ${String((index % 12) + 1).padStart(2, "0")} · Zone ${String.fromCharCode(65 + (index % 6))}`,
    };
  },
);

export const merchants: Merchant[] = [
  ...coreMerchants,
  ...generatedHomeDepotMerchants,
];

const coreCardholders: Cardholder[] = [
  {
    id: "ch-1",
    distributorId: "dist-nova",
    name: "Elena Radu",
    email: "elena@example.com",
    phone: "+40 721 555 011",
    status: "active",
    cardIssuedAt: "2026-05-20",
  },
  {
    id: "ch-2",
    distributorId: "dist-nova",
    name: "Andrei Pop",
    email: "andrei@example.com",
    phone: "+40 722 555 014",
    status: "active",
    cardIssuedAt: "2026-05-22",
  },
  {
    id: "ch-3",
    distributorId: "dist-aria",
    name: "Mina Torres",
    email: "mina@example.com",
    phone: "+1 404 555 0191",
    status: "active",
    cardIssuedAt: "2026-06-25",
  },
  {
    id: "ch-4",
    distributorId: "dist-river-city",
    name: "Caleb Jones",
    email: "caleb@example.com",
    phone: "+1 404 555 0192",
    status: "invited",
  },
  {
    id: "ch-5",
    distributorId: "dist-home-depot",
    name: "Priya Shah",
    email: "priya@example.com",
    phone: "+1 404 555 0193",
    status: "active",
    cardIssuedAt: "2026-06-28",
  },
  {
    id: "ch-6",
    distributorId: "dist-brightpath",
    name: "Sam Rivera",
    email: "sam@example.com",
    phone: "+1 404 555 0194",
    status: "invited",
  },
  { id: "ch-7", distributorId: "dist-nova", name: "Prototype Member 007", email: "member-007@example.invalid", phone: "+1 000 000 0007", status: "active", cardIssuedAt: "2026-07-01" },
  { id: "ch-8", distributorId: "dist-nova", name: "Prototype Member 008", email: "member-008@example.invalid", phone: "+1 000 000 0008", status: "active", cardIssuedAt: "2026-07-02" },
  { id: "ch-9", distributorId: "dist-nova", name: "Prototype Member 009", email: "member-009@example.invalid", phone: "+1 000 000 0009", status: "active", cardIssuedAt: "2026-07-03" },
  { id: "ch-10", distributorId: "dist-aria", name: "Prototype Member 010", email: "member-010@example.invalid", phone: "+1 000 000 0010", status: "active", cardIssuedAt: "2026-07-04" },
  { id: "ch-11", distributorId: "dist-aria", name: "Prototype Member 011", email: "member-011@example.invalid", phone: "+1 000 000 0011", status: "active", cardIssuedAt: "2026-07-05" },
  { id: "ch-12", distributorId: "dist-aria", name: "Prototype Member 012", email: "member-012@example.invalid", phone: "+1 000 000 0012", status: "active", cardIssuedAt: "2026-07-06" },
  { id: "ch-13", distributorId: "dist-river-city", name: "Prototype Member 013", email: "member-013@example.invalid", phone: "+1 000 000 0013", status: "active", cardIssuedAt: "2026-07-07" },
  { id: "ch-14", distributorId: "dist-river-city", name: "Prototype Member 014", email: "member-014@example.invalid", phone: "+1 000 000 0014", status: "active", cardIssuedAt: "2026-07-08" },
  { id: "ch-15", distributorId: "dist-river-city", name: "Prototype Member 015", email: "member-015@example.invalid", phone: "+1 000 000 0015", status: "active", cardIssuedAt: "2026-07-09" },
  { id: "ch-16", distributorId: "dist-home-depot", name: "Prototype Member 016", email: "member-016@example.invalid", phone: "+1 000 000 0016", status: "active", cardIssuedAt: "2026-07-10" },
  { id: "ch-17", distributorId: "dist-home-depot", name: "Prototype Member 017", email: "member-017@example.invalid", phone: "+1 000 000 0017", status: "active", cardIssuedAt: "2026-07-11" },
  { id: "ch-18", distributorId: "dist-home-depot", name: "Prototype Member 018", email: "member-018@example.invalid", phone: "+1 000 000 0018", status: "active", cardIssuedAt: "2026-07-12" },
  { id: "ch-19", distributorId: "dist-brightpath", name: "Prototype Member 019", email: "member-019@example.invalid", phone: "+1 000 000 0019", status: "active", cardIssuedAt: "2026-07-13" },
  { id: "ch-20", distributorId: "dist-brightpath", name: "Prototype Member 020", email: "member-020@example.invalid", phone: "+1 000 000 0020", status: "active", cardIssuedAt: "2026-07-14" },
  { id: "ch-21", distributorId: "dist-brightpath", name: "Prototype Member 021", email: "member-021@example.invalid", phone: "+1 000 000 0021", status: "active", cardIssuedAt: "2026-07-15" },
];

const generatedHomeDepotCardholders: Cardholder[] = Array.from(
  { length: 396 },
  (_, index) => {
    const sequence = index + 5;
    const reference = String(sequence).padStart(3, "0");
    return {
      id: `ch-home-generated-${reference}`,
      distributorId: "dist-home-depot",
      name: `Prototype User ${reference}`,
      email: `prototype-user-${reference}@example.invalid`,
      phone: `+1 000 100 ${String(sequence).padStart(4, "0")}`,
      status: sequence % 37 === 0 ? "suspended" : "active",
      cardIssuedAt: `2026-07-${String((index % 23) + 1).padStart(2, "0")}`,
    };
  },
);

export const cardholders: Cardholder[] = [
  ...coreCardholders,
  ...generatedHomeDepotCardholders,
];

const baseTransactions: Omit<Transaction, "merchantId">[] = [
  {
    id: "txn-1",
    distributorId: "dist-nova",
    cardholderId: "ch-1",
    amount: 42.5,
    currency: "USD",
    description: "Reward redemption",
    createdAt: "2026-06-27",
  },
  {
    id: "txn-2",
    distributorId: "dist-nova",
    cardholderId: "ch-2",
    amount: 88.2,
    currency: "USD",
    description: "In-store earn",
    createdAt: "2026-06-26",
  },
  {
    id: "txn-3",
    distributorId: "dist-aria",
    cardholderId: "ch-3",
    amount: 125,
    currency: "USD",
    description: "Merch drop purchase",
    createdAt: "2026-06-28",
  },
  {
    id: "txn-4",
    distributorId: "dist-river-city",
    cardholderId: "ch-4",
    amount: 74,
    currency: "USD",
    description: "Game-day perk",
    createdAt: "2026-06-28",
  },
  {
    id: "txn-5",
    distributorId: "dist-home-depot",
    cardholderId: "ch-5",
    amount: 319,
    currency: "USD",
    description: "Project rewards earn",
    createdAt: "2026-06-29",
  },
  {
    id: "txn-6",
    distributorId: "dist-brightpath",
    cardholderId: "ch-6",
    amount: 50,
    currency: "USD",
    description: "Supporter gift",
    createdAt: "2026-06-29",
  },
  {
    id: "txn-7",
    distributorId: "dist-nova",
    cardholderId: "ch-1",
    amount: 24.75,
    currency: "USD",
    description: "Grocery rewards earn",
    createdAt: "2026-07-01",
  },
  {
    id: "txn-8",
    distributorId: "dist-aria",
    cardholderId: "ch-3",
    amount: 45,
    currency: "USD",
    description: "Member event purchase",
    createdAt: "2026-07-02",
  },
  {
    id: "txn-9",
    distributorId: "dist-home-depot",
    cardholderId: "ch-5",
    amount: 67.4,
    currency: "USD",
    description: "Tool rental rewards earn",
    createdAt: "2026-07-03",
  },
  {
    id: "txn-10",
    distributorId: "dist-river-city",
    cardholderId: "ch-4",
    amount: 18,
    currency: "USD",
    description: "Stadium concession purchase",
    createdAt: "2026-07-04",
  },
  {
    id: "txn-11",
    distributorId: "dist-nova",
    cardholderId: "ch-2",
    amount: 15,
    currency: "USD",
    description: "Welcome reward redemption",
    createdAt: "2026-07-05",
  },
  {
    id: "txn-12",
    distributorId: "dist-brightpath",
    cardholderId: "ch-6",
    amount: 100,
    currency: "USD",
    description: "Monthly supporter gift",
    createdAt: "2026-07-06",
  },
  {
    id: "txn-13",
    distributorId: "dist-aria",
    cardholderId: "ch-3",
    amount: 29.99,
    currency: "USD",
    description: "Limited merchandise purchase",
    createdAt: "2026-07-07",
  },
  {
    id: "txn-14",
    distributorId: "dist-home-depot",
    cardholderId: "ch-5",
    amount: 12.5,
    currency: "USD",
    description: "Workshop perk redemption",
    createdAt: "2026-07-08",
  },
  {
    id: "txn-15",
    distributorId: "dist-nova",
    cardholderId: "ch-1",
    amount: 156.8,
    currency: "USD",
    description: "In-store rewards earn",
    createdAt: "2026-07-09",
  },
  {
    id: "txn-16",
    distributorId: "dist-river-city",
    cardholderId: "ch-4",
    amount: 85,
    currency: "USD",
    description: "Match ticket purchase",
    createdAt: "2026-07-10",
  },
  {
    id: "txn-17",
    distributorId: "dist-brightpath",
    cardholderId: "ch-6",
    amount: 25,
    currency: "USD",
    description: "Campaign reward adjustment",
    createdAt: "2026-07-11",
  },
  {
    id: "txn-18",
    distributorId: "dist-home-depot",
    cardholderId: "ch-5",
    amount: 489.25,
    currency: "USD",
    description: "Project materials rewards earn",
    createdAt: "2026-07-12",
  },
  {
    id: "txn-19",
    distributorId: "dist-aria",
    cardholderId: "ch-3",
    amount: 20,
    currency: "USD",
    description: "VIP access perk redemption",
    createdAt: "2026-07-13",
  },
  {
    id: "txn-20",
    distributorId: "dist-nova",
    cardholderId: "ch-2",
    amount: 63.15,
    currency: "USD",
    description: "Weekend bonus earn",
    createdAt: "2026-07-14",
  },
  {
    id: "txn-21",
    distributorId: "dist-river-city",
    cardholderId: "ch-4",
    amount: 32,
    currency: "USD",
    description: "Club shop purchase",
    createdAt: "2026-07-14",
  },
  {
    id: "txn-22",
    distributorId: "dist-brightpath",
    cardholderId: "ch-6",
    amount: 75,
    currency: "USD",
    description: "Community supporter gift",
    createdAt: "2026-07-15",
  },
  {
    id: "txn-23",
    distributorId: "dist-home-depot",
    cardholderId: "ch-5",
    amount: 94.6,
    currency: "USD",
    description: "Garden center rewards earn",
    createdAt: "2026-07-15",
  },
  {
    id: "txn-24",
    distributorId: "dist-nova",
    cardholderId: "ch-1",
    amount: 10,
    currency: "USD",
    description: "Loyalty credit adjustment",
    createdAt: "2026-07-15",
  },
];

const merchantIdsByDistributor: Record<string, string[]> = {
  "dist-nova": ["merchant-nova-harbor", "merchant-nova-cafe", "merchant-nova-fuel", "merchant-nova-green"],
  "dist-aria": ["merchant-aria-venue", "merchant-aria-studio", "merchant-aria-events", "merchant-aria-lounge"],
  "dist-river-city": ["merchant-river-concourse", "merchant-river-shop", "merchant-river-tickets", "merchant-river-grill"],
  "dist-home-depot": ["merchant-home-north", "merchant-home-rental", "merchant-home-garden", "merchant-home-pro"],
  "dist-brightpath": ["merchant-bright-giving", "merchant-bright-gala", "merchant-bright-store", "merchant-bright-cafe"],
};

const additionalTransactionSeeds: Omit<Transaction, "id" | "currency">[] = [
  { distributorId: "dist-nova", merchantId: "merchant-nova-harbor", cardholderId: "ch-7", amount: 37.25, description: "Weekly grocery rewards earn", createdAt: "2026-07-16" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-cafe", cardholderId: "ch-8", amount: 12.8, description: "Café purchase", createdAt: "2026-07-17" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-fuel", cardholderId: "ch-9", amount: 58.4, description: "Fuel rewards earn", createdAt: "2026-07-18" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-green", cardholderId: "ch-1", amount: 22, description: "Fresh produce reward redemption", createdAt: "2026-07-19" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-cafe", cardholderId: "ch-7", amount: 8, description: "Member credit adjustment", createdAt: "2026-07-20" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-harbor", cardholderId: "ch-8", amount: 91.3, description: "Household purchase", createdAt: "2026-07-21" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-green", cardholderId: "ch-9", amount: 16.75, description: "Local produce rewards earn", createdAt: "2026-07-22" },
  { distributorId: "dist-nova", merchantId: "merchant-nova-fuel", cardholderId: "ch-2", amount: 44.1, description: "Fuel purchase", createdAt: "2026-07-23" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-venue", cardholderId: "ch-10", amount: 68, description: "Tour merchandise purchase", createdAt: "2026-07-16" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-studio", cardholderId: "ch-11", amount: 32.5, description: "Limited print purchase", createdAt: "2026-07-17" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-events", cardholderId: "ch-12", amount: 95, description: "Member event ticket purchase", createdAt: "2026-07-18" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-lounge", cardholderId: "ch-3", amount: 18.75, description: "Lounge rewards earn", createdAt: "2026-07-19" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-events", cardholderId: "ch-10", amount: 25, description: "VIP perk redemption", createdAt: "2026-07-20" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-studio", cardholderId: "ch-11", amount: 14, description: "Fan club credit adjustment", createdAt: "2026-07-21" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-venue", cardholderId: "ch-12", amount: 120, description: "Collector bundle purchase", createdAt: "2026-07-22" },
  { distributorId: "dist-aria", merchantId: "merchant-aria-lounge", cardholderId: "ch-3", amount: 27.4, description: "Event dining purchase", createdAt: "2026-07-23" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-concourse", cardholderId: "ch-13", amount: 21.5, description: "Match-day concession purchase", createdAt: "2026-07-16" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-shop", cardholderId: "ch-14", amount: 64, description: "Club apparel purchase", createdAt: "2026-07-17" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-tickets", cardholderId: "ch-15", amount: 110, description: "Home match ticket purchase", createdAt: "2026-07-18" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-grill", cardholderId: "ch-4", amount: 36.2, description: "Supporter rewards earn", createdAt: "2026-07-19" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-concourse", cardholderId: "ch-13", amount: 9.5, description: "Half-time perk redemption", createdAt: "2026-07-20" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-shop", cardholderId: "ch-14", amount: 18, description: "Member credit adjustment", createdAt: "2026-07-21" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-tickets", cardholderId: "ch-15", amount: 145, description: "Cup match ticket purchase", createdAt: "2026-07-22" },
  { distributorId: "dist-river-city", merchantId: "merchant-river-grill", cardholderId: "ch-4", amount: 42.8, description: "Team dinner rewards earn", createdAt: "2026-07-23" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-north", cardholderId: "ch-16", amount: 214.8, description: "Home repair materials purchase", createdAt: "2026-07-16" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-rental", cardholderId: "ch-17", amount: 79, description: "Equipment rental rewards earn", createdAt: "2026-07-17" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-garden", cardholderId: "ch-18", amount: 54.35, description: "Seasonal garden purchase", createdAt: "2026-07-18" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-pro", cardholderId: "ch-5", amount: 630, description: "Contractor materials purchase", createdAt: "2026-07-19" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-garden", cardholderId: "ch-16", amount: 18.5, description: "Workshop perk redemption", createdAt: "2026-07-20" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-rental", cardholderId: "ch-17", amount: 35, description: "Rental credit adjustment", createdAt: "2026-07-21" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-north", cardholderId: "ch-18", amount: 127.9, description: "Hardware rewards earn", createdAt: "2026-07-22" },
  { distributorId: "dist-home-depot", merchantId: "merchant-home-pro", cardholderId: "ch-5", amount: 342.65, description: "Pro account purchase", createdAt: "2026-07-23" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-giving", cardholderId: "ch-19", amount: 50, description: "Community supporter gift", createdAt: "2026-07-16" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-gala", cardholderId: "ch-20", amount: 175, description: "Benefit event ticket purchase", createdAt: "2026-07-17" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-store", cardholderId: "ch-21", amount: 28.5, description: "Outreach merchandise purchase", createdAt: "2026-07-18" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-cafe", cardholderId: "ch-6", amount: 14.25, description: "Volunteer café rewards earn", createdAt: "2026-07-19" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-giving", cardholderId: "ch-19", amount: 100, description: "Monthly supporter gift", createdAt: "2026-07-20" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-gala", cardholderId: "ch-20", amount: 25, description: "Event perk redemption", createdAt: "2026-07-21" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-store", cardholderId: "ch-21", amount: 12, description: "Campaign credit adjustment", createdAt: "2026-07-22" },
  { distributorId: "dist-brightpath", merchantId: "merchant-bright-cafe", cardholderId: "ch-6", amount: 22.8, description: "Community lunch purchase", createdAt: "2026-07-23" },
];

const homeDepotClusterPatterns = [
  {
    cardholderId: "ch-5",
    transactions: [
      { merchantId: "merchant-home-north", amount: 86.45, description: "Electrical supplies purchase" },
      { merchantId: "merchant-home-rental", amount: 129, description: "Weekend equipment rental" },
      { merchantId: "merchant-home-garden", amount: 43.2, description: "Garden rewards earn" },
      { merchantId: "merchant-home-pro", amount: 518.75, description: "Pro desk materials purchase" },
      { merchantId: "merchant-home-north", amount: 24, description: "Hardware perk redemption" },
      { merchantId: "merchant-home-rental", amount: 15, description: "Rental loyalty adjustment" },
      { merchantId: "merchant-home-garden", amount: 72.6, description: "Outdoor project purchase" },
    ],
  },
  {
    cardholderId: "ch-16",
    transactions: [
      { merchantId: "merchant-home-garden", amount: 38.9, description: "Plant care purchase" },
      { merchantId: "merchant-home-north", amount: 164.3, description: "Paint supplies rewards earn" },
      { merchantId: "merchant-home-pro", amount: 275, description: "Pro account materials purchase" },
      { merchantId: "merchant-home-rental", amount: 62, description: "Power tool rental purchase" },
      { merchantId: "merchant-home-garden", amount: 19.95, description: "Garden workshop perk redemption" },
      { merchantId: "merchant-home-north", amount: 47.8, description: "Fasteners purchase" },
      { merchantId: "merchant-home-pro", amount: 30, description: "Project credit adjustment" },
    ],
  },
  {
    cardholderId: "ch-17",
    transactions: [
      { merchantId: "merchant-home-rental", amount: 145, description: "Floor care rental purchase" },
      { merchantId: "merchant-home-pro", amount: 384.4, description: "Lumber package purchase" },
      { merchantId: "merchant-home-north", amount: 55.25, description: "Lighting rewards earn" },
      { merchantId: "merchant-home-garden", amount: 33.1, description: "Seasonal plants purchase" },
      { merchantId: "merchant-home-rental", amount: 21, description: "Rental perk redemption" },
      { merchantId: "merchant-home-pro", amount: 96.7, description: "Jobsite supplies purchase" },
      { merchantId: "merchant-home-north", amount: 12.5, description: "Member credit adjustment" },
    ],
  },
  {
    cardholderId: "ch-18",
    transactions: [
      { merchantId: "merchant-home-north", amount: 118.6, description: "Storage solutions purchase" },
      { merchantId: "merchant-home-garden", amount: 67.75, description: "Patio rewards earn" },
      { merchantId: "merchant-home-rental", amount: 89, description: "Landscape tool rental purchase" },
      { merchantId: "merchant-home-pro", amount: 442.2, description: "Contractor order purchase" },
      { merchantId: "merchant-home-north", amount: 28.4, description: "Safety equipment purchase" },
      { merchantId: "merchant-home-garden", amount: 17, description: "Seasonal perk redemption" },
      { merchantId: "merchant-home-rental", amount: 25, description: "Rental credit adjustment" },
    ],
  },
] satisfies {
  cardholderId: string;
  transactions: { merchantId: string; amount: number; description: string }[];
}[];

const homeDepotClusterTransactions = homeDepotClusterPatterns.flatMap(
  (pattern) =>
    pattern.transactions.map((transaction, index) => ({
      ...transaction,
      distributorId: "dist-home-depot",
      cardholderId: pattern.cardholderId,
      currency: "USD",
      createdAt: `2026-07-${String(16 + (index % 8)).padStart(2, "0")}`,
    })),
);

const generatedHomeDepotMerchantIds = [
  "merchant-home-north",
  "merchant-home-rental",
  "merchant-home-garden",
  "merchant-home-pro",
  ...generatedHomeDepotMerchants.map(({ id }) => id),
];
const generatedTransactionDescriptions = [
  "Project materials purchase",
  "Equipment rental rewards earn",
  "Seasonal garden purchase",
  "Pro account purchase",
  "Hardware rewards earn",
  "Workshop perk redemption",
  "Tool rental purchase",
  "Project credit adjustment",
];

const homeDepotCommunityCount = 7;
const homeDepotMerchantCommunities = Array.from(
  { length: homeDepotCommunityCount },
  (_, communityIndex) =>
    generatedHomeDepotMerchantIds.filter(
      (_, merchantIndex) =>
        merchantIndex % homeDepotCommunityCount === communityIndex,
    ),
);

const generatedHomeDepotTransactions: Transaction[] =
  generatedHomeDepotCardholders.flatMap((cardholder, userIndex) =>
    Array.from(
      { length: 2 + (mixFixtureSeed(userIndex * 43 + 17) % 3) },
      (_, relationshipIndex) => {
      const homeCommunity =
        mixFixtureSeed(userIndex * 67 + 29) % homeDepotCommunityCount;
      const isBridge = relationshipIndex >= 2;
      const targetCommunity = isBridge
        ? (homeCommunity +
            1 +
            (mixFixtureSeed(userIndex * 97 + relationshipIndex * 31) %
              (homeDepotCommunityCount - 1))) %
          homeDepotCommunityCount
        : homeCommunity;
      const communityMerchants =
        homeDepotMerchantCommunities[targetCommunity];
      const merchantIndex =
        mixFixtureSeed(
          userIndex * 131 + relationshipIndex * 47 + targetCommunity * 19,
        ) % communityMerchants.length;
      const amount =
        18 +
        (mixFixtureSeed(userIndex * 37 + relationshipIndex * 53) % 470) +
        (mixFixtureSeed(userIndex * 17 + relationshipIndex * 11) % 100) / 100;

      return {
        id: `txn-home-generated-${String(userIndex + 5).padStart(3, "0")}-${relationshipIndex + 1}`,
        distributorId: "dist-home-depot",
        merchantId: communityMerchants[merchantIndex],
        cardholderId: cardholder.id,
        amount: Number(amount.toFixed(2)),
        currency: "USD",
        description:
          generatedTransactionDescriptions[
            mixFixtureSeed(userIndex * 23 + relationshipIndex * 41) %
              generatedTransactionDescriptions.length
          ],
        createdAt: `2026-07-${String((mixFixtureSeed(userIndex * 59 + relationshipIndex * 73) % 23) + 1).padStart(2, "0")}`,
      };
    }),
  );

function mixFixtureSeed(seed: number) {
  let value = seed + 0x6d2b79f5;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return (value ^ (value >>> 14)) >>> 0;
}

export const transactions: Transaction[] = [
  ...baseTransactions.map((transaction, index) => {
    const merchantIds = merchantIdsByDistributor[transaction.distributorId];
    return {
      ...transaction,
      merchantId: merchantIds[index % merchantIds.length],
    };
  }),
  ...additionalTransactionSeeds.map((transaction, index) => ({
    ...transaction,
    id: `txn-${baseTransactions.length + index + 1}`,
    currency: "USD",
  })),
  ...homeDepotClusterTransactions.map((transaction, index) => ({
    ...transaction,
    id: `txn-${baseTransactions.length + additionalTransactionSeeds.length + index + 1}`,
  })),
  ...generatedHomeDepotTransactions,
];

export const invitations: Invitation[] = [
  {
    token: "invite-lumen",
    distributorId: "dist-lumen",
    email: "ops@lumenfit.example",
    role: "network_admin",
    status: "sent",
    expiresAt: "2026-07-05",
  },
];

export const auditEvents: AuditEvent[] = [
  {
    id: "audit-1",
    scope: "network",
    actor: "Ari Santos",
    action: "Sent invitation",
    target: "Lumen Fitness",
    createdAt: "2026-06-26",
  },
  {
    id: "audit-2",
    scope: "distributor",
    actor: "Nova Market Co.",
    action: "Published landing page",
    target: "Nova Rewards",
    createdAt: "2026-06-24",
  },
];
