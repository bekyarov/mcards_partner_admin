export type Role =
  | "partner_admin"
  | "partner_staff"
  | "network_admin"
  | "network_staff"
  | "cardholder"
  | "prospect";

export type Permission =
  | "analytics:read"
  | "distributor:read"
  | "distributor:create"
  | "distributor:update"
  | "feature:update"
  | "network:update"
  | "moderation:moderate"
  | "transaction:read"
  | "transaction:export"
  | "signup:manage"
  | "card:update"
  | "app_config:update"
  | "cardholder:read"
  | "cardholder:create"
  | "cardholder:update"
  | "history:read";

export type DistributorStatus =
  | "draft"
  | "pending_review"
  | "provisioned"
  | "invited"
  | "active"
  | "suspended"
  | "rejected";

export type DistributorType =
  | "retail"
  | "hospitality"
  | "membership"
  | "nonprofit"
  | "celebrity"
  | "church"
  | "school"
  | "sports_team";

export type BrandTheme = {
  primary: string;
  secondary: string;
  accent: string;
  ink: string;
  surface: string;
};

export type LandingSiteType = "partner" | "distributor";

export type LandingContent = {
  siteType: LandingSiteType;
  audience: string;
  goal: string;
  eyebrow: string;
  title: string;
  description: string;
  ctaLabel: string;
  heroImage: string;
  sections: { title: string; body: string }[];
};

export type Network = {
  id: string;
  name: string;
  slug: string;
  brand: BrandTheme;
  landing: LandingContent;
  stats: {
    distributors: number;
    activeCardholders: number;
    monthlyTransactions: number;
    pendingApplications: number;
  };
};

export type Distributor = {
  id: string;
  networkId: string;
  name: string;
  slug: string;
  status: DistributorStatus;
  type: DistributorType;
  ownerEmail: string;
  brand: BrandTheme;
  createdAt: string;
};

export type CardProduct = {
  id: string;
  distributorId: string;
  name: string;
  design: {
    label: string;
    numberPreview: string;
    gradientFrom: string;
    gradientTo: string;
    textColor: string;
  };
  terms: {
    expiry: string;
    redemption: string;
    notes: string;
  };
  publishedAt?: string;
};

export type FeatureEntitlement = {
  key: string;
  label: string;
  description: string;
  category: string;
  entitled: boolean;
  enabled: boolean;
};

export type AppConfig = {
  distributorId: string;
  theme: BrandTheme;
  landing: LandingContent;
  signupFields: string[];
  walletAssets: {
    appleWallet: boolean;
    googleWallet: boolean;
  };
  publishedAt?: string;
};

export type Cardholder = {
  id: string;
  distributorId: string;
  name: string;
  email: string;
  phone: string;
  status: "invited" | "active" | "suspended";
  cardIssuedAt?: string;
};

export type Merchant = {
  id: string;
  distributorId: string;
  name: string;
  category:
    | "donation"
    | "entertainment"
    | "events"
    | "food_and_beverage"
    | "grocery"
    | "retail"
    | "services";
  location: string;
};

export type Transaction = {
  id: string;
  distributorId: string;
  merchantId: string;
  cardholderId: string;
  amount: number;
  currency: string;
  description: string;
  createdAt: string;
};

export type Application = {
  id: string;
  company: string;
  contact: string;
  desiredType: Distributor["type"];
  status: "new" | "reviewing" | "approved" | "rejected";
  submittedAt: string;
};

export type Invitation = {
  token: string;
  distributorId: string;
  email: string;
  role: "network_admin";
  status: "sent" | "opened" | "accepted" | "revoked" | "expired";
  expiresAt: string;
  acceptedAt?: string;
};

export type AuditEvent = {
  id: string;
  scope: "network" | "distributor";
  actor: string;
  action: string;
  target: string;
  createdAt: string;
};
