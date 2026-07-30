import type { loadOrganizationSettings } from "@/modules/organizations";
import type {
  ConfigurationKind,
  loadConfigurationWorkspace,
} from "@/modules/program-config";
import type {
  AppConfig,
  CardProduct,
  Distributor,
  DistributorStatus,
  DistributorType,
} from "./types";

export type ConfigurationWorkspace = Awaited<
  ReturnType<typeof loadConfigurationWorkspace>
>;

type OrganizationSettings = Awaited<
  ReturnType<typeof loadOrganizationSettings>
>;

export function configurationDocument(
  workspace: ConfigurationWorkspace,
  kind: ConfigurationKind,
  fallback: Record<string, unknown>
) {
  const configuration = workspace.configurations.find(
    (candidate) => candidate.kind === kind
  );
  const publishedDocument = configuration?.submissions
    .map(({ comparison }) => comparison.currentPublished)
    .find(
      (published) =>
        published?.versionId === configuration.publication?.versionId
    )?.document;
  const document = publishedDocument ?? configuration?.draft?.document;
  return document && typeof document === "object" && !Array.isArray(document)
    ? (document as Record<string, unknown>)
    : fallback;
}

export function isConfigurationPublished(
  workspace: ConfigurationWorkspace,
  kind: ConfigurationKind
) {
  return Boolean(
    workspace.configurations.find((candidate) => candidate.kind === kind)
      ?.publication
  );
}

function nested(
  source: Record<string, unknown>,
  key: string
): Record<string, unknown> {
  const value = source[key];
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown, fallback: string) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

function optionalText(value: unknown) {
  return typeof value === "string" && value.trim() ? value : undefined;
}

export function distributorPresentation(
  id: string,
  organization: OrganizationSettings,
  verticalKey: string | undefined,
  brandDocument: Record<string, unknown>,
  createdAt?: string
): Distributor {
  const colors = nested(brandDocument, "colors");
  return {
    id,
    networkId: "mcards-partner-network",
    name: organization.name,
    slug: id,
    status: presentationStatus(organization.status),
    type: presentationType(verticalKey),
    ownerEmail:
      organization.contactEmail ??
      organization.supportEmail ??
      "support@mcards.com",
    brand: {
      primary: text(colors.primary, organization.brandColor ?? "#1e3a5f"),
      secondary: text(colors.secondary, "#1f8a70"),
      accent: text(colors.accent, "#f6c453"),
      ink: "#102027",
      surface: text(colors.background, "#f4fbf8"),
    },
    createdAt: createdAt ?? new Date().toISOString().slice(0, 10),
  };
}

export function cardPresentation(
  distributorId: string,
  organizationName: string,
  document: Record<string, unknown>,
  published: boolean
): CardProduct {
  const providerStyling = nested(document, "providerStyling");
  const presentation = nested(document, "presentation");
  return {
    id: `${distributorId}-card`,
    distributorId,
    name: text(document.name, `${organizationName} Card`),
    design: {
      label: text(document.networkLabel, `${organizationName} Rewards`),
      numberPreview: `4821  7710  ${text(presentation.lastFour, "9024")}`,
      gradientFrom: text(
        providerStyling.gradientStart ?? presentation.cardBase,
        "#1e3a5f"
      ),
      gradientMiddle:
        optionalText(providerStyling.gradientMiddle) ?? null,
      gradientTo: text(
        providerStyling.gradientEnd ?? presentation.cardGlow,
        "#1f8a70"
      ),
      textColor: "#ffffff",
      logoMark: text(presentation.logoMark, organizationName.slice(0, 1)),
      ...(optionalText(presentation.backgroundStyle)
        ? {
            backgroundStyle: optionalText(
              presentation.backgroundStyle
            ) as CardProduct["design"]["backgroundStyle"],
          }
        : {}),
    },
    terms: {
      expiry: "Program terms apply.",
      redemption: text(
        document.description,
        "Earn and redeem card benefits."
      ),
      notes: "Published configuration controls the live card experience.",
    },
    ...(published ? { publishedAt: new Date().toISOString() } : {}),
  };
}

export function appPresentation(
  distributor: Distributor,
  brandDocument: Record<string, unknown>,
  appDocument: Record<string, unknown>,
  published = true
): AppConfig {
  return {
    distributorId: distributor.id,
    theme: distributor.brand,
    landing: {
      siteType: "distributor",
      audience: "Cardholders and supporters",
      goal: "Launch the branded card program",
      eyebrow: `${distributor.name} card program`,
      title: text(appDocument.homeTitle, `Join ${distributor.name}`),
      description: text(
        brandDocument.description,
        "A connected card experience with rewards, wallet access, and program benefits."
      ),
      ctaLabel: "Sign up",
      heroImage: "",
      sections: [],
    },
    signupFields: ["name", "email"],
    walletAssets: {
      appleWallet: true,
      googleWallet: true,
    },
    ...(published ? { publishedAt: new Date().toISOString() } : {}),
  };
}

export function presentationStatus(value: string): DistributorStatus {
  const values: DistributorStatus[] = [
    "draft",
    "pending_review",
    "provisioned",
    "invited",
    "active",
    "suspended",
    "rejected",
  ];
  return values.includes(value as DistributorStatus)
    ? (value as DistributorStatus)
    : "draft";
}

export function presentationType(value: string | undefined): DistributorType {
  const values: DistributorType[] = [
    "retail",
    "hospitality",
    "membership",
    "nonprofit",
    "celebrity",
    "church",
    "school",
    "sports_team",
  ];
  return values.includes(value as DistributorType)
    ? (value as DistributorType)
    : "membership";
}
