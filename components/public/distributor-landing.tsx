import {
  NetworkBrandPage,
  networks,
  pageSectionOptions,
  type CardNetworkConfig,
  type PageSectionId,
  type SectionContent,
} from "@/components/network-brand-page";
import type { AppConfig, CardProduct, Distributor } from "@/lib/network-builder/types";

export function DistributorLanding({
  distributor,
  appConfig,
  card,
}: {
  distributor: Distributor;
  appConfig: AppConfig;
  card: CardProduct;
}) {
  return <NetworkBrandPage network={createDistributorBrandPage(distributor, appConfig, card)} />;
}

function createDistributorBrandPage(
  distributor: Distributor,
  appConfig: AppConfig,
  card: CardProduct,
): CardNetworkConfig {
  const template = networks[0];
  const sections = appConfig.landing.sections.length > 0
    ? appConfig.landing.sections.map((section, index) => ({
        eyebrow: index === 0 ? "Program" : index === 1 ? "Experience" : "Launch",
        title: section.title,
        body: section.body,
      }))
    : template.sections;
  const sectionContent = createSectionContent(distributor, appConfig, card);

  return {
    ...template,
    id: distributor.id,
    name: distributor.name,
    siteType: "distributor",
    vertical: `${capitalize(distributor.type.replace("_", " "))} card network`,
    poweredBy: "mCards",
    tagline: appConfig.landing.eyebrow,
    headline: appConfig.landing.title,
    subheadline: appConfig.landing.description,
    audience: appConfig.landing.audience,
    primaryCta: appConfig.landing.ctaLabel,
    secondaryCta: "Preview app",
    logoMark: distributor.name.slice(0, 1).toUpperCase(),
    cardLabel: card.design.label,
    lastFour: card.design.numberPreview.split(/\s+/).at(-1) ?? "7780",
    cardholder: `${capitalizeAudience(appConfig.landing.audience)} Cardholder`,
    dashboardTitle: `${distributor.name} command center`,
    portalTitle: `${distributor.name} admin portal`,
    colors: {
      ink: appConfig.theme.ink,
      surface: appConfig.theme.surface,
      tint: "#ffffff",
      primary: appConfig.theme.primary,
      accent: appConfig.theme.accent,
      secondary: appConfig.theme.secondary,
      card: card.design.gradientFrom,
      cardGlow: card.design.gradientTo,
    },
    features: [
      "Wallet-ready card",
      "Distributor portal included",
      "Rewards and updates",
    ],
    stats: [
      { value: "1", label: "Distributor portal" },
      { value: String(appConfig.landing.sections.length || 3), label: "Launch sections" },
      { value: appConfig.walletAssets.appleWallet || appConfig.walletAssets.googleWallet ? "2" : "1", label: "Wallet surfaces" },
    ],
    adminTools: [
      "Card design",
      "Cardholder signup",
      "Rewards configuration",
      "Launch reporting",
    ],
    memberBenefits: [
      card.terms.redemption,
      "Program updates",
      "Wallet access",
      "Distributor rewards",
    ],
    builderInputs: [
      "Distributor identity",
      "Card terms",
      "Signup fields",
      "App modules",
      "Launch content",
    ],
    portalMetrics: [
      { label: "Setup status", value: distributor.status, delta: "Ready" },
      { label: "Signup fields", value: String(appConfig.signupFields.length), delta: "Configured" },
      { label: "Wallet assets", value: appConfig.walletAssets.appleWallet || appConfig.walletAssets.googleWallet ? "On" : "Draft", delta: "Prepared" },
    ],
    offers: [
      {
        title: "Launch benefit",
        description: card.terms.redemption,
        value: "Live",
      },
      {
        title: "Card terms",
        description: card.terms.expiry,
        value: "Terms",
      },
      {
        title: "Program notes",
        description: card.terms.notes,
        value: "Info",
      },
    ],
    sections,
    sectionContent,
    enabledSections: pageSectionOptions.map((section) => section.id),
    sectionOrder: pageSectionOptions.map((section) => section.id),
  };
}

function createSectionContent(
  distributor: Distributor,
  appConfig: AppConfig,
  card: CardProduct,
): Partial<Record<PageSectionId, SectionContent>> {
  const [firstSection, secondSection, thirdSection] = appConfig.landing.sections;

  return {
    platform: {
      eyebrow: firstSection?.title ?? "Program hub",
      title: `${distributor.name} is ready to launch a branded cardholder experience.`,
      body: firstSection?.body ?? appConfig.landing.goal,
    },
    card: {
      eyebrow: "The card",
      title: card.design.label,
      body: `${card.terms.redemption} ${card.terms.expiry}`,
    },
    "branded-program": {
      eyebrow: "Distributor-branded",
      title: `A public page, portal, and app experience for ${distributor.name}.`,
      body: secondSection?.body ?? "The distributor gets a branded setup that can keep evolving after provisioning.",
    },
    portal: {
      eyebrow: "Distributor admin",
      title: `${distributor.name} admin portal`,
      body: "Manage card setup, campaigns, content, app modules, team access, and launch handoff from one workspace.",
    },
    "member-app": {
      eyebrow: "Cardholder app",
      title: "A mobile experience for rewards, updates, and wallet access.",
      body: thirdSection?.body ?? "Cardholders get a distributor-branded place to activate benefits and follow program updates.",
    },
    rewards: {
      eyebrow: "Rewards",
      title: "Benefits configured around this distributor.",
      body: card.terms.redemption,
    },
    join: {
      eyebrow: appConfig.landing.eyebrow,
      title: appConfig.landing.title,
      body: appConfig.landing.description,
    },
    "final-cta": {
      eyebrow: "Ready to join",
      title: `Activate your ${card.design.label}.`,
      body: appConfig.landing.description,
    },
  };
}

function capitalize(value: string) {
  return value.replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function capitalizeAudience(value: string) {
  const firstWord = value.split(/\s+/)[0] || "Supporter";
  return capitalize(firstWord);
}
