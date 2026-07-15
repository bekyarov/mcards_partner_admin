import { featureCatalog, network } from "@/lib/network-builder/fixtures";
import type { AppConfig, CardProduct, Distributor, DistributorType, FeatureEntitlement } from "@/lib/network-builder/types";

export const createdDistributorsStorageKey = "mcards-created-distributors";

export function prototypeDistributorStateStorageKey(slug: string) {
  return `mcards-distributor:${slug}`;
}

export type CreatedDistributorRecord = {
  distributor: Distributor;
  state: {
    card: CardProduct;
    appConfig: AppConfig;
    features: FeatureEntitlement[];
  };
};

export function createPrototypeDistributor({
  accent = "#f2c94c",
  cardLabel,
  name,
  ownerEmail,
  primary = "#1f4d46",
  secondary = "#2f9a8f",
  slug,
  type = "retail",
}: {
  accent?: string;
  cardLabel?: string;
  name?: string;
  ownerEmail?: string;
  primary?: string;
  secondary?: string;
  slug: string;
  type?: DistributorType;
}): CreatedDistributorRecord {
  const normalizedSlug = normalizeDistributorSlug(slug);
  const displayName = name?.trim() || titleFromSlug(normalizedSlug);
  const distributorId = `local-${normalizedSlug}`;
  const cardName = cardLabel?.trim() || `${displayName} Card`;

  const brand = {
    primary,
    secondary,
    accent,
    ink: "#111827",
    surface: "#ffffff",
  };

  const distributor: Distributor = {
    id: distributorId,
    networkId: network.id,
    name: displayName,
    slug: normalizedSlug,
    status: "provisioned",
    type,
    ownerEmail: ownerEmail?.trim() || `owner@${normalizedSlug}.example`,
    brand,
    createdAt: new Date().toISOString().slice(0, 10),
  };

  const card: CardProduct = {
    id: `card-${normalizedSlug}`,
    distributorId,
    name: `${displayName} Card`,
    design: {
      label: cardName,
      numberPreview: "4918  2304  7780",
      gradientFrom: primary,
      gradientTo: secondary,
      textColor: "#ffffff",
    },
    terms: {
      expiry: "Rewards expire 12 months after issue.",
      redemption: "Earn rewards on eligible purchases.",
      notes: "Launch terms can be refined before publishing.",
    },
  };

  const appConfig: AppConfig = {
    distributorId,
    theme: brand,
    landing: {
      siteType: "distributor",
      audience: "cardholders",
      goal: "Launch a branded cardholder program.",
      eyebrow: `${displayName} card network`,
      title: `Join ${displayName}`,
      description: `Activate your ${cardName} and access rewards, updates, and cardholder benefits.`,
      ctaLabel: "Get started",
      heroImage: "",
      sections: [
        { title: "Branded card", body: "A ready-to-launch cardholder experience for this distributor." },
        { title: "Rewards access", body: "Members can discover offers, campaigns, and app benefits." },
        { title: "Launch support", body: "Partner admins can keep editing setup after provisioning." },
      ],
    },
    signupFields: ["name", "email", "phone"],
    walletAssets: {
      appleWallet: true,
      googleWallet: true,
    },
  };

  return {
    distributor,
    state: {
      card,
      appConfig,
      features: featureCatalog,
    },
  };
}

export function normalizeDistributorSlug(slug: string) {
  return slug
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "new-distributor";
}

function titleFromSlug(slug: string) {
  return slug
    .split("-")
    .filter(Boolean)
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1))
    .join(" ") || "New Distributor";
}
