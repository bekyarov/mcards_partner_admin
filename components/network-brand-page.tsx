import type { CSSProperties, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import Image from "next/image";
import {
  ArrowRight,
  Banknote,
  BarChart3,
  Bell,
  Battery,
  Building2,
  Check,
  CircleDollarSign,
  CreditCard,
  FileJson,
  Gift,
  Grid3X3,
  Globe2,
  HandCoins,
  History,
  Home,
  LayoutDashboard,
  LayoutTemplate,
  LockKeyhole,
  MoreHorizontal,
  Palette,
  PanelTop,
  QrCode,
  Rocket,
  Send,
  ShieldCheck,
  Signal,
  Store,
  User,
  Users,
  WalletCards,
  Wifi,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PageSectionId =
  | "surface-strip"
  | "platform"
  | "card"
  | "branded-program"
  | "builder-flow"
  | "flywheel"
  | "giving-automation"
  | "portal"
  | "fund-management"
  | "member-app"
  | "rewards"
  | "join"
  | "config"
  | "final-cta";

export type SectionContent = {
  eyebrow: string;
  title: string;
  body: string;
};

export type NetworkSiteType = "partner" | "distributor";

export type NetworkSiteProfile = {
  label: string;
  audience: string;
  goal: string;
  headline: string;
  subheadline: string;
  primaryCta: string;
  secondaryCta: string;
};

export const pageSectionOptions: { id: PageSectionId; label: string }[] = [
  { id: "surface-strip", label: "Launch Surfaces" },
  { id: "platform", label: "Platform" },
  { id: "card", label: "Card" },
  { id: "branded-program", label: "Branded Program" },
  { id: "builder-flow", label: "How It Works" },
  { id: "flywheel", label: "Community Flywheel" },
  { id: "giving-automation", label: "Giving Automation" },
  { id: "portal", label: "Admin Portal" },
  { id: "fund-management", label: "Fund Management" },
  { id: "member-app", label: "Member App" },
  { id: "rewards", label: "Rewards" },
  { id: "join", label: "Join" },
  { id: "config", label: "Config Schema" },
  { id: "final-cta", label: "Final CTA" },
];

export type CardBackgroundStyle =
  | "aurora"
  | "blue-glow"
  | "violet-token"
  | "violet-token-dark"
  | "pink-haze"
  | "pink-haze-dark"
  | "white-mark"
  | "slate-mark";

export const cardBackgroundPresets: {
  id: CardBackgroundStyle;
  label: string;
  card: string;
  cardGlow: string;
  preview: string;
}[] = [
  {
    id: "aurora",
    label: "Aurora",
    card: "#edf4ff",
    cardGlow: "#1e40af",
    preview:
      "radial-gradient(circle at 88% 80%, #173b9b 0 16%, transparent 42%), linear-gradient(135deg, #edf4ff 0%, #f8fbff 52%, #2448ad 100%)",
  },
  {
    id: "blue-glow",
    label: "Blue glow",
    card: "#82acf4",
    cardGlow: "#153b9b",
    preview: "linear-gradient(135deg, #82acf4 0%, #8ab5f6 58%, #173b9b 100%)",
  },
  {
    id: "violet-token",
    label: "Violet token",
    card: "#eeeaff",
    cardGlow: "#a855f7",
    preview:
      "radial-gradient(circle at 59% 18%, #ffffff 0 7%, #d9d7db 7.5% 10%, transparent 10.5%), radial-gradient(circle at 92% 60%, rgba(255,255,255,0.18) 0 13%, transparent 13.5%), linear-gradient(150deg, #f2efff 0%, #eeeaff 58%, #c084fc 58.5%, #9c4dcc 100%)",
  },
  {
    id: "violet-token-dark",
    label: "Purple token",
    card: "#a78bfa",
    cardGlow: "#7e22ce",
    preview:
      "radial-gradient(circle at 59% 18%, #ffffff 0 7%, #d9d7db 7.5% 10%, transparent 10.5%), radial-gradient(circle at 92% 60%, rgba(255,255,255,0.16) 0 13%, transparent 13.5%), linear-gradient(150deg, #a78bfa 0%, #a78bfa 58%, #9b5bd4 58.5%, #7730aa 100%)",
  },
  {
    id: "pink-haze",
    label: "Pink haze",
    card: "#fff1f5",
    cardGlow: "#ec4899",
    preview:
      "radial-gradient(circle at 92% 32%, rgba(217,70,239,0.62) 0 16%, transparent 38%), linear-gradient(135deg, #fff1f5 0%, #fff8fb 46%, #f472b6 100%)",
  },
  {
    id: "pink-haze-dark",
    label: "Rose glow",
    card: "#f093bc",
    cardGlow: "#d9468d",
    preview: "radial-gradient(circle at 72% 40%, #e879f9 0 4%, transparent 30%), linear-gradient(135deg, #f093bc 0%, #ee8ab8 58%, #d9468d 100%)",
  },
  {
    id: "white-mark",
    label: "White mark",
    card: "#f9fafb",
    cardGlow: "#e5e7eb",
    preview:
      "radial-gradient(circle at 0% 62%, rgba(229,231,235,0.8) 0 22%, transparent 22.5%), linear-gradient(135deg, #ffffff 0%, #f9fafb 74%, #eceff4 100%)",
  },
  {
    id: "slate-mark",
    label: "Slate mark",
    card: "#a3a3a3",
    cardGlow: "#737373",
    preview:
      "radial-gradient(circle at 0% 62%, rgba(229,231,235,0.26) 0 22%, transparent 22.5%), linear-gradient(135deg, #b8b8b8 0%, #a3a3a3 72%, #8a8a8a 100%)",
  },
];

export type CardNetworkConfig = {
  id: string;
  name: string;
  siteType?: NetworkSiteType;
  siteProfiles?: Partial<Record<NetworkSiteType, NetworkSiteProfile>>;
  vertical: string;
  poweredBy: string;
  tagline: string;
  headline: string;
  subheadline: string;
  audience: string;
  primaryCta: string;
  secondaryCta: string;
  logoMark: string;
  logoImage?: string;
  cardLabel: string;
  lastFour: string;
  cardholder: string;
  cardBackgroundImage?: string;
  cardBackgroundStyle?: CardBackgroundStyle;
  dashboardTitle: string;
  portalTitle: string;
  colors: {
    ink: string;
    surface: string;
    tint: string;
    primary: string;
    accent: string;
    secondary: string;
    card: string;
    cardGlow: string;
  };
  features: string[];
  stats: { value: string; label: string }[];
  adminTools: string[];
  memberBenefits: string[];
  builderInputs: string[];
  portalMetrics: { label: string; value: string; delta: string }[];
  offers: { title: string; description: string; value: string }[];
  sections: {
    eyebrow: string;
    title: string;
    body: string;
  }[];
  sectionContent?: Partial<Record<PageSectionId, SectionContent>>;
  enabledSections?: PageSectionId[];
  sectionOrder?: PageSectionId[];
};

type SelectableSectionId = PageSectionId | "hero";

type NetworkBrandPageProps = {
  network: CardNetworkConfig;
  editorMode?: boolean;
  previewMode?: "responsive" | "mobile";
  selectedSection?: SelectableSectionId;
  onSelectSection?: (sectionId: SelectableSectionId) => void;
};

export const networks: CardNetworkConfig[] = [
  {
    id: "messiah",
    name: "Messiah",
    vertical: "Church card network",
    poweredBy: "mCards",
    tagline: "One card. One community. One mission.",
    headline: "Messiah Card Ecosystem",
    subheadline:
      "Enable giving, rewards, and everyday spending through a branded SuperApp built for faith communities.",
    audience: "Church administrators and members",
    primaryCta: "Get Started",
    secondaryCta: "Try Member Demo",
    logoMark: "M",
    cardLabel: "community debit",
    lastFour: "1234",
    cardholder: "Messiah Member",
    dashboardTitle: "Faith community command center",
    portalTitle: "Church administrator portal",
    colors: {
      ink: "#2a1d16",
      surface: "#f6f0e6",
      tint: "#fffaf2",
      primary: "#bf642a",
      accent: "#dda042",
      secondary: "#1a100b",
      card: "#18110d",
      cardGlow: "#e07b2c",
    },
    features: ["Keep existing bank", "No bank switching", "Free for members"],
    stats: [
      { value: "1", label: "branded portal" },
      { value: "4", label: "launch surfaces" },
      { value: "24/7", label: "member access" },
    ],
    adminTools: ["Giving rewards", "Church portal", "Member invitations", "Campaign reporting"],
    memberBenefits: ["Mobile wallet card", "Local rewards", "Mission giving", "Community updates"],
    builderInputs: ["Church name", "Giving rules", "Member groups", "Local partners", "Campaign goals"],
    portalMetrics: [
      { label: "Members invited", value: "2,418", delta: "+18%" },
      { label: "Giving actions", value: "841", delta: "+32%" },
      { label: "Reward redemptions", value: "5,204", delta: "+11%" },
    ],
    offers: [
      {
        title: "Sunday giving boost",
        description: "Reward members who set recurring gifts or complete a giving challenge.",
        value: "3x",
      },
      {
        title: "Community merchant rewards",
        description: "Promote local businesses that support church programs and ministries.",
        value: "8%",
      },
      {
        title: "Mission milestone",
        description: "Unlock special incentives when the community reaches a shared goal.",
        value: "$25k",
      },
    ],
    sections: [
      {
        eyebrow: "The platform",
        title: "The operating system for faith communities",
        body: "One login for administrators to launch campaigns, invite members, configure card rules, and track community engagement.",
      },
      {
        eyebrow: "Member app",
        title: "A branded wallet experience for every member",
        body: "Members receive a preconfigured digital card, rewards marketplace, giving tools, and program updates inside one SuperApp.",
      },
      {
        eyebrow: "Rewards",
        title: "Turn everyday spending into shared impact",
        body: "Route card activity into custom reward rules that support churches, causes, partner merchants, and member milestones.",
      },
    ],
  },
  {
    id: "campus",
    name: "CampusPass",
    vertical: "University card network",
    poweredBy: "mCards",
    tagline: "Spend, access, reward, repeat.",
    headline: "CampusPass Student Card",
    subheadline:
      "A university-branded card program for student rewards, campus access, dining perks, and alumni-funded incentives.",
    audience: "Students, alumni teams, and campus operators",
    primaryCta: "Launch Campus",
    secondaryCta: "Preview App",
    logoMark: "C",
    cardLabel: "student debit",
    lastFour: "2048",
    cardholder: "CampusPass Student",
    dashboardTitle: "Campus engagement command center",
    portalTitle: "University operator portal",
    colors: {
      ink: "#12201c",
      surface: "#eef7f1",
      tint: "#f8fffb",
      primary: "#16805d",
      accent: "#f0b83a",
      secondary: "#0f3329",
      card: "#10241f",
      cardGlow: "#1fb27f",
    },
    features: ["Campus perks", "Alumni funded", "Wallet ready"],
    stats: [
      { value: "9", label: "student cohorts" },
      { value: "38", label: "campus partners" },
      { value: "12k", label: "eligible students" },
    ],
    adminTools: ["Cohort rewards", "Merchant offers", "Dining campaigns", "Alumni funding"],
    memberBenefits: ["Student discounts", "Event passes", "Cashback goals", "Campus alerts"],
    builderInputs: ["School identity", "Student cohorts", "Dining partners", "Alumni sponsors", "Event calendar"],
    portalMetrics: [
      { label: "Cards activated", value: "8,910", delta: "+27%" },
      { label: "Dining rewards", value: "14,382", delta: "+21%" },
      { label: "Event check-ins", value: "3,640", delta: "+44%" },
    ],
    offers: [
      {
        title: "Dining hall streak",
        description: "Reward weekly campus dining activity with sponsor-funded cashback.",
        value: "5x",
      },
      {
        title: "Bookstore week",
        description: "Create a launch campaign for books, supplies, and campus gear.",
        value: "12%",
      },
      {
        title: "Alumni challenge",
        description: "Unlock student rewards when alumni groups fund a matching pool.",
        value: "$50k",
      },
    ],
    sections: [
      {
        eyebrow: "Program hub",
        title: "A card network for student life",
        body: "Configure branded pages, cohort rules, merchant offers, and campaigns for each campus from one builder workflow.",
      },
      {
        eyebrow: "Student wallet",
        title: "Benefits follow students everywhere",
        body: "Students see available rewards, event incentives, dining perks, and wallet card controls in a familiar mobile experience.",
      },
      {
        eyebrow: "Operators",
        title: "Measure adoption by school, group, and offer",
        body: "Campus teams can inspect enrollments, card activations, offer performance, and engagement without custom development.",
      },
    ],
  },
  {
    id: "health",
    name: "CareCircle",
    vertical: "Healthcare card network",
    poweredBy: "mCards",
    tagline: "Better benefits for healthier routines.",
    headline: "CareCircle Benefit Card",
    subheadline:
      "A configurable card and rewards experience for clinics, care plans, wellness partners, and patient engagement programs.",
    audience: "Care teams, members, and wellness partners",
    primaryCta: "Build Program",
    secondaryCta: "View Portal",
    logoMark: "CC",
    cardLabel: "benefit debit",
    lastFour: "7788",
    cardholder: "CareCircle Member",
    dashboardTitle: "Patient engagement command center",
    portalTitle: "Care program administrator portal",
    colors: {
      ink: "#14232e",
      surface: "#edf5f8",
      tint: "#f8fcfe",
      primary: "#247c94",
      accent: "#7fba6a",
      secondary: "#0d3141",
      card: "#0d2531",
      cardGlow: "#46b7d1",
    },
    features: ["Wellness rewards", "Partner funded", "Care reminders"],
    stats: [
      { value: "6", label: "care journeys" },
      { value: "72%", label: "task completion" },
      { value: "18", label: "wellness partners" },
    ],
    adminTools: ["Benefit rules", "Partner network", "Engagement nudges", "Care reporting"],
    memberBenefits: ["Healthy rewards", "Care tasks", "Wallet card", "Wellness reminders"],
    builderInputs: ["Care plan", "Eligibility rules", "Wellness tasks", "Partner locations", "Reward funding"],
    portalMetrics: [
      { label: "Members enrolled", value: "18,420", delta: "+15%" },
      { label: "Care tasks done", value: "31,884", delta: "+26%" },
      { label: "Partner visits", value: "6,208", delta: "+19%" },
    ],
    offers: [
      {
        title: "Screening completion",
        description: "Incentivize preventive visits and annual screenings with funded rewards.",
        value: "$20",
      },
      {
        title: "Pharmacy adherence",
        description: "Encourage medication routines with eligible purchase reminders.",
        value: "4x",
      },
      {
        title: "Wellness partner visit",
        description: "Reward approved activity at gyms, clinics, and nutrition partners.",
        value: "10%",
      },
    ],
    sections: [
      {
        eyebrow: "Care programs",
        title: "Launch benefit cards by condition, plan, or region",
        body: "Generate patient-facing pages, card rules, wellness incentives, and partner-funded offers from structured configs.",
      },
      {
        eyebrow: "Member journey",
        title: "Guide the next healthy action",
        body: "Members receive timely rewards for visits, screenings, medication adherence, and approved partner purchases.",
      },
      {
        eyebrow: "Administration",
        title: "Coordinate benefits without fragmented tools",
        body: "Care teams manage content, offers, partner eligibility, and reporting in a single branded portal.",
      },
    ],
  },
];

const launchSteps = [
  {
    title: "Describe the vertical",
    body: "Capture target audience, program goals, partner model, card rules, and required product surfaces.",
  },
  {
    title: "Generate the brand kit",
    body: "Create page copy, color tokens, card visuals, navigation, app modules, and portal terminology.",
  },
  {
    title: "Configure the network",
    body: "Map rewards, eligibility, campaigns, distributors, merchant offers, and backend feature toggles.",
  },
  {
    title: "Launch every surface",
    body: "Publish the landing page, administrator portal, member app, wallet card, and reporting dashboard.",
  },
];

const surfaces = [
  { icon: PanelTop, label: "Landing page", detail: "Public acquisition and education" },
  { icon: LayoutDashboard, label: "Admin portal", detail: "Program setup and reporting" },
  { icon: WalletCards, label: "Member app", detail: "Wallet card, rewards, and actions" },
  { icon: Store, label: "Marketplace", detail: "Partner offers and campaigns" },
];

const defaultSectionContent: Record<PageSectionId, SectionContent> = {
  "surface-strip": {
    eyebrow: "Launch surfaces",
    title: "Publish every surface from one builder.",
    body: "Coordinate the public page, admin portal, member app, and marketplace from the same generated network configuration.",
  },
  platform: {
    eyebrow: "The platform",
    title: "",
    body: "",
  },
  card: {
    eyebrow: "The card",
    title: "The community rewards card that gives back.",
    body: "A digital and physical card linked to the bank account members already have. No bank switching required.",
  },
  "branded-program": {
    eyebrow: "Program-branded",
    title: "Your community. Your card.",
    body: "Every distributor customizes and brands its own card for its members. Designs, colors, messaging, and calls to action are controlled from the builder.",
  },
  "builder-flow": {
    eyebrow: "AI builder workflow",
    title: "Turn a vertical brief into a complete launch package.",
    body: "The builder captures a structured configuration, then transforms it into branded pages, portal modules, card visuals, copy, offers, and product rules.",
  },
  flywheel: {
    eyebrow: "The community flywheel",
    title: "Every purchase creates community impact.",
    body: "A self-reinforcing cycle of giving, rewards, growth, and shared prosperity. The more the community spends, the more the community gains.",
  },
  "giving-automation": {
    eyebrow: "Giving automation",
    title: "Turn everyday spending into everyday impact.",
    body: "RoundUp giving and automated contribution rules create consistent participation without adding friction to the member experience.",
  },
  portal: {
    eyebrow: "Admin portal",
    title: "",
    body: "Give distributors and program owners the tools to manage members, rewards, content, card settings, campaigns, and reporting.",
  },
  "fund-management": {
    eyebrow: "Donation & fund management",
    title: "Complete financial stewardship.",
    body: "Track every dollar. Manage every campaign. Measure every outcome with complete visibility for leaders, boards, and members.",
  },
  "member-app": {
    eyebrow: "",
    title: "",
    body: "",
  },
  rewards: {
    eyebrow: "",
    title: "",
    body: "",
  },
  join: {
    eyebrow: "Join your community",
    title: "Made for members like you.",
    body: "Give members a clear path to card access, rewards, giving tools, and program updates.",
  },
  config: {
    eyebrow: "Structured configuration",
    title: "Every brand page is generated from the same product schema.",
    body: "Brand tokens, product modules, member benefits, and generated surfaces stay connected in one editable configuration.",
  },
  "final-cta": {
    eyebrow: "Ready to launch",
    title: "",
    body: "Use the generated configuration to publish the next card network experience.",
  },
};

export function getPageSectionContent(network: CardNetworkConfig, sectionId: PageSectionId): SectionContent {
  const legacyContent =
    sectionId === "platform"
      ? network.sections[0]
      : sectionId === "member-app"
        ? network.sections[1]
        : sectionId === "rewards"
          ? network.sections[2]
          : undefined;
  const fallback = legacyContent ?? defaultSectionContent[sectionId];
  const override = network.sectionContent?.[sectionId];

  return {
    eyebrow: override?.eyebrow ?? fallback.eyebrow,
    title:
      override?.title ??
      (sectionId === "portal"
        ? network.portalTitle
        : sectionId === "final-cta"
          ? `Build the next ${network.vertical.toLowerCase()} in minutes.`
          : fallback.title),
    body: override?.body ?? fallback.body,
  };
}

export function NetworkBrandPage({
  network,
  editorMode = false,
  previewMode = "responsive",
  selectedSection,
  onSelectSection,
}: NetworkBrandPageProps) {
  const themeStyle = {
    "--builder-ink": network.colors.ink,
    "--builder-surface": network.colors.surface,
    "--builder-tint": network.colors.tint,
    "--builder-primary": network.colors.primary,
    "--builder-accent": network.colors.accent,
    "--builder-secondary": network.colors.secondary,
    "--builder-card": network.colors.card,
    "--builder-card-glow": network.colors.cardGlow,
  } as CSSProperties;

  return (
    <main
      className={cn(
        "min-h-screen overflow-x-hidden bg-[var(--builder-surface)] text-[var(--builder-ink)]",
        previewMode === "mobile" ? "mobile-preview-page" : "",
      )}
      style={themeStyle}
    >
      <GeneratedBrandPage
        editorMode={editorMode}
        network={network}
        onSelectSection={onSelectSection}
        previewMode={previewMode}
        selectedSection={selectedSection}
      />
    </main>
  );
}

function GeneratedBrandPage({
  editorMode,
  network,
  selectedSection,
  onSelectSection,
}: NetworkBrandPageProps) {
  const isEnabled = (sectionId: PageSectionId) =>
    !network.enabledSections || network.enabledSections.includes(sectionId);
  const sectionOrder = network.sectionOrder ?? pageSectionOptions.map((section) => section.id);
  const renderSelectableSection = (
    sectionId: SelectableSectionId,
    _label: string,
    content: ReactNode,
  ) => {
    if (!editorMode) {
      return (
        <div key={sectionId} className="contents">
          {content}
        </div>
      );
    }

    const isSelected = selectedSection === sectionId;

    return (
      <div
        key={sectionId}
        className={cn(
          "group/editor-section relative cursor-pointer outline outline-0 outline-offset-[-3px] transition",
          "hover:outline-2 hover:outline-[var(--builder-primary)]/60",
          isSelected ? "outline-2 outline-[var(--builder-primary)]" : "",
        )}
        onClick={(event) => {
          event.stopPropagation();
          onSelectSection?.(sectionId);
        }}
        role="button"
        tabIndex={0}
      >
        {content}
      </div>
    );
  };

  const renderSection = (sectionId: PageSectionId) => {
    if (!isEnabled(sectionId)) return null;

    const label = pageSectionOptions.find((section) => section.id === sectionId)?.label ?? sectionId;

    switch (sectionId) {
      case "surface-strip":
        return renderSelectableSection(sectionId, label, <SurfaceStrip />);
      case "platform":
        return renderSelectableSection(sectionId, label, <PlatformSection network={network} />);
      case "card":
        return renderSelectableSection(sectionId, label, <CardSection network={network} />);
      case "branded-program":
        return renderSelectableSection(sectionId, label, <BrandedProgramSection network={network} />);
      case "builder-flow":
        return renderSelectableSection(sectionId, label, <BuilderFlowSection network={network} />);
      case "flywheel":
        return renderSelectableSection(sectionId, label, <FlywheelSection network={network} />);
      case "giving-automation":
        return renderSelectableSection(sectionId, label, <GivingAutomationSection network={network} />);
      case "portal":
        return renderSelectableSection(sectionId, label, <PortalSection network={network} />);
      case "fund-management":
        return renderSelectableSection(sectionId, label, <FundManagementSection network={network} />);
      case "member-app":
        return renderSelectableSection(sectionId, label, <MemberAppSection network={network} />);
      case "rewards":
        return renderSelectableSection(sectionId, label, <RewardsSection network={network} />);
      case "join":
        return renderSelectableSection(sectionId, label, <JoinSection network={network} />);
      case "config":
        return renderSelectableSection(sectionId, label, <ConfigSection network={network} />);
      case "final-cta":
        return renderSelectableSection(sectionId, label, <FinalCta network={network} />);
    }
  };

  return (
    <>
      <BrandNav network={network} />
      {renderSelectableSection("hero", "Hero", <HeroSection network={network} />)}
      {sectionOrder.map(renderSection)}
    </>
  );
}

function BrandNav({ network }: { network: CardNetworkConfig }) {
  return (
    <nav className="border-b border-black/10 bg-[var(--builder-tint)]">
      <div className="brand-nav-inner mx-auto flex min-h-16 max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:min-h-20 sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <LogoMark network={network} className="size-9 sm:size-11" imageClassName="size-full" />
          <div className="flex min-w-0 items-center gap-3">
            <span className="brand-nav-name truncate text-base font-semibold sm:text-xl">{network.name}</span>
            <span className="hidden h-6 w-px bg-black/15 sm:block" />
            <span className="brand-powered-by hidden text-sm font-medium text-black/50 sm:block">
              Powered by {network.poweredBy}
            </span>
          </div>
        </div>
        <div className="brand-nav-links hidden items-center gap-8 text-sm font-semibold text-black/55 lg:flex">
          <a href="#platform">Platform</a>
          <a href="#builder">How it works</a>
          <a href="#portal">Portal</a>
          <a href="#app">Member app</a>
          <a href="#rewards">Rewards</a>
        </div>
        <Button className="brand-nav-cta h-9 shrink-0 px-3 text-xs sm:h-10 sm:px-4 sm:text-sm bg-[var(--builder-primary)] text-white hover:bg-[var(--builder-primary)]/90">
          {network.primaryCta}
        </Button>
      </div>
    </nav>
  );
}

function HeroSection({ network }: { network: CardNetworkConfig }) {
  return (
    <section className="brand-hero relative overflow-hidden bg-[var(--builder-secondary)] text-white">
      <div className="brand-hero-bg absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,0.5),transparent_70%),radial-gradient(circle_at_72%_32%,var(--builder-card-glow),transparent_34%)] lg:bg-[linear-gradient(90deg,rgba(0,0,0,0.55),transparent_62%),radial-gradient(circle_at_76%_40%,var(--builder-card-glow),transparent_30%)]" />
      <div className="absolute inset-x-0 bottom-0 h-px bg-white/10" />
      <div className="absolute inset-x-0 bottom-0 h-48 bg-[linear-gradient(to_top,rgba(0,0,0,0.25),transparent)]" />
      <div className="brand-hero-grid mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-5 sm:py-16 lg:min-h-[720px] lg:grid-cols-[minmax(0,1.12fr)_500px] lg:gap-12">
        <div className="relative z-10">
          <div className="brand-eyebrow mb-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--builder-accent)] sm:mb-7 sm:text-xs sm:tracking-[0.24em]">
            <span className="h-px w-8 bg-[var(--builder-accent)] sm:w-10" />
            {network.tagline}
          </div>
          <h1 className="brand-hero-title max-w-4xl text-[3rem] font-semibold leading-[1] tracking-normal sm:text-6xl md:text-7xl lg:text-[3.5rem] xl:text-[4rem]">
            {network.headline}
          </h1>
          <p className="brand-hero-copy mt-6 max-w-2xl text-base leading-7 text-white/78 sm:mt-7 md:text-xl">{network.subheadline}</p>
          <div className="brand-hero-actions mt-7 flex flex-col gap-3 min-[380px]:flex-row sm:mt-9">
            <Button className="brand-action-button h-11 bg-[var(--builder-primary)] px-4 text-sm text-white hover:bg-[var(--builder-primary)]/90 sm:h-12 sm:px-6 sm:text-base">
              {network.primaryCta}
              <ArrowRight />
            </Button>
            <Button
              variant="outline"
              className="brand-action-button h-11 border-white/30 bg-white/5 px-4 text-sm text-white hover:bg-white/10 hover:text-white sm:h-12 sm:px-6 sm:text-base"
            >
              {network.secondaryCta}
            </Button>
          </div>
          <div className="brand-hero-features mt-7 grid gap-3 text-sm text-white/78 min-[380px]:grid-cols-3 sm:mt-10 sm:flex sm:flex-wrap sm:gap-6">
            {network.features.map((feature) => (
              <span key={feature} className="flex items-center gap-2">
                <Check className="size-4 text-[var(--builder-accent)]" />
                {feature}
              </span>
            ))}
          </div>
          <a href="#platform" className="brand-scroll-link mt-9 inline-flex items-center gap-2 text-sm font-semibold text-white/60 sm:mt-12">
            Scroll to explore
            <ArrowRight className="size-4 rotate-90" />
          </a>
        </div>

        <div className="relative z-10">
          <CardMockup network={network} />
          <div className="brand-stat-grid mx-auto mt-8 grid max-w-[480px] overflow-hidden rounded-md border border-white/15 bg-white/10 backdrop-blur min-[380px]:grid-cols-3 sm:mt-10">
            {network.stats.map((stat) => (
              <div key={stat.label} className="border-b border-white/10 p-4 last:border-b-0 min-[380px]:border-b-0 min-[380px]:border-r min-[380px]:last:border-r-0">
                <p className="text-xl font-semibold sm:text-2xl">{stat.value}</p>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.12em] text-white/55 sm:text-xs">{stat.label}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function CardMockup({ network }: { network: CardNetworkConfig }) {
  const isLightCard = isLightCardBackground(network);

  return (
    <div
      className="brand-card-mockup relative mx-auto aspect-[1.58/1] w-[92%] max-w-[500px] overflow-hidden rounded-2xl bg-[var(--builder-card)] bg-cover bg-center p-4 shadow-2xl ring-4 ring-black/20 sm:w-full sm:rotate-[-4deg] sm:rounded-[28px] sm:p-7 sm:ring-8"
      style={getCardBackgroundStyle(network)}
    >
      <div
        className={cn(
          "brand-card-gloss absolute inset-0 rounded-2xl opacity-90 sm:rounded-[28px]",
          network.cardBackgroundStyle || network.cardBackgroundImage
            ? "bg-[linear-gradient(135deg,rgba(255,255,255,0.08),transparent_48%)]"
            : "bg-[radial-gradient(circle_at_35%_30%,var(--builder-card-glow),transparent_30%),linear-gradient(135deg,rgba(255,255,255,0.18),transparent_48%)]",
        )}
      />
      <div className={cn("absolute inset-x-5 top-1/2 h-px sm:inset-x-8", isLightCard ? "bg-black/10" : "bg-white/10")} />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between">
          <div>
            <LogoMark
              network={network}
              className={cn("size-9 sm:size-12", isLightCard ? "bg-black/5 text-black/70" : "bg-white/12")}
              imageClassName="size-full"
            />
            <p className={cn("mt-2 text-[10px] uppercase tracking-[0.18em] sm:mt-3 sm:text-xs sm:tracking-[0.22em]", isLightCard ? "text-black/45" : "text-white/55")}>{network.name}</p>
          </div>
          <CreditCard className={cn("size-8 sm:size-11", isLightCard ? "text-black/65" : "text-white/80")} />
        </div>
        <div>
          <p className={cn("text-right text-xs sm:text-sm", isLightCard ? "text-black/55" : "text-white/70")}>{network.cardLabel}</p>
          <div className="mt-2 flex items-center justify-between gap-3 sm:mt-3 sm:gap-4">
            <p className={cn("text-base tracking-[0.18em] sm:text-2xl sm:tracking-[0.28em]", isLightCard ? "text-black/75" : "text-white/90")}>•••• •••• ••••</p>
            <p className={cn("text-lg sm:text-2xl", isLightCard ? "text-black/75" : "text-white")}>{network.lastFour}</p>
          </div>
          <div className="mt-4 flex items-end justify-between gap-3 sm:mt-6 sm:gap-5">
            <div>
              <p className={cn("text-[9px] uppercase tracking-[0.18em] sm:text-[10px] sm:tracking-[0.22em]", isLightCard ? "text-black/35" : "text-white/45")}>Cardholder</p>
              <p className={cn("mt-1 text-xs font-medium sm:text-sm", isLightCard ? "text-black/75" : "text-white/85")}>{network.cardholder}</p>
            </div>
            <div className="flex -space-x-3">
              <span className="block size-8 rounded-full bg-[var(--builder-primary)] sm:size-12" />
              <span className="block size-8 rounded-full bg-[var(--builder-accent)] opacity-90 sm:size-12" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function SurfaceStrip() {
  return (
    <section className="border-b border-black/10 bg-[var(--builder-tint)]">
      <div className="mx-auto grid max-w-7xl gap-0 px-4 py-4 sm:px-5 sm:py-6 md:grid-cols-4">
        {surfaces.map((surface) => (
          <div key={surface.label} className="flex items-center gap-4 border-b border-black/10 py-4 last:border-b-0 md:border-b-0 md:border-r md:px-5 md:first:pl-0 md:last:border-r-0">
            <div className="grid size-11 shrink-0 place-items-center rounded-md bg-[var(--builder-primary)]/10 text-[var(--builder-primary)]">
              <surface.icon className="size-5" />
            </div>
            <div>
              <p className="font-semibold">{surface.label}</p>
              <p className="mt-1 text-sm text-black/55">{surface.detail}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function PlatformSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "platform");

  return (
    <section id="platform" className="bg-[var(--builder-surface)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <SectionHeading
          eyebrow={content.eyebrow}
          title={content.title}
          body={content.body}
        />
        <div className="mt-8 grid gap-4 sm:mt-12 md:grid-cols-3 md:gap-5">
          <FeatureBlock icon={Rocket} title="Launch verticals fast" body="Create a complete product suite from a reusable card-network schema instead of designing every program from scratch." />
          <FeatureBlock icon={ShieldCheck} title="Control program rules" body="Configure eligibility, rewards, merchant categories, member groups, and funding logic for each network." />
          <FeatureBlock icon={Globe2} title="Publish every surface" body="Generate the public page, distributor portal, admin dashboard, member app, and reward catalog from one source." />
        </div>
      </div>
    </section>
  );
}

function CardSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "card");

  return (
    <section className="bg-[var(--builder-tint)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-5 lg:grid-cols-[1fr_1fr] lg:gap-14">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">
            {content.body}
          </p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            <FeatureBlock
              icon={Banknote}
              title="Keep your existing bank"
              body="Members connect checking, savings, debit cards, and existing banking relationships."
            />
            <FeatureBlock
              icon={ShieldCheck}
              title={`Add the power of ${network.name}`}
              body="Enhanced rewards, community benefits, giving tools, security controls, and revenue sharing."
            />
          </div>
        </div>
        <div className="rounded-md border border-black/10 bg-white/70 p-4 shadow-sm sm:p-5">
          <div className="mb-4 flex flex-col gap-2 min-[380px]:flex-row min-[380px]:items-center min-[380px]:justify-between">
            <p className="text-sm font-semibold">{network.name} card stack</p>
            <span className="w-fit rounded-md bg-[var(--builder-primary)]/10 px-3 py-1 text-xs font-bold text-[var(--builder-primary)]">
              Illustrative interface
            </span>
          </div>
          <CardMockup network={network} />
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {["Checking account", "Savings account", "Debit card", "Banking relationships"].map((item) => (
              <div key={item} className="flex items-center gap-3 rounded-md border border-black/10 bg-[var(--builder-surface)] p-3">
                <Check className="size-4 text-[var(--builder-primary)]" />
                <span className="text-sm font-medium text-black/65">{item}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function BrandedProgramSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "branded-program");

  return (
    <section className="bg-[var(--builder-surface)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <div className="rounded-md border border-black/10 bg-[var(--builder-secondary)] p-4 text-white shadow-xl sm:p-6">
          <p className="break-all text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--builder-accent)] sm:text-xs sm:tracking-[0.22em]">
            {network.name.toLowerCase()}.community/your-program
          </p>
          <div className="mt-6 rounded-md bg-[var(--builder-tint)] p-4 text-[var(--builder-ink)] sm:mt-8 sm:p-5">
            <div className="flex items-start gap-3 min-[380px]:items-center">
              <LogoMark network={network} className="size-12" imageClassName="size-full" />
              <div className="min-w-0">
                <p className="text-base font-semibold sm:text-lg">{network.name} community page</p>
                <p className="text-sm text-black/50">Custom branding controlled by the program owner</p>
              </div>
            </div>
            <div className="mt-8 grid gap-3 sm:grid-cols-3">
              {network.stats.map((stat) => (
                <div key={stat.label} className="rounded-md border border-black/10 bg-white p-4">
                  <p className="text-2xl font-semibold">{stat.value}</p>
                  <p className="mt-1 text-xs font-medium uppercase tracking-[0.12em] text-black/45">{stat.label}</p>
                </div>
              ))}
            </div>
            <div className="mt-5 h-28 rounded-md bg-[linear-gradient(135deg,var(--builder-primary),var(--builder-accent))]" />
          </div>
        </div>

        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">
            {content.body}
          </p>
          <div className="mt-8 grid gap-5 sm:grid-cols-3">
            <MiniPoint title="Your designs" body="Card artwork and member page styled to your program." />
            <MiniPoint title="Your colors & messaging" body="Brand colors, voice, and copy fully under your control." />
            <MiniPoint title="Funds flow back to you" body="Program economics return to the organization that launched it." />
          </div>
        </div>
      </div>
    </section>
  );
}

function BuilderFlowSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "builder-flow");

  return (
    <section id="builder" className="bg-[var(--builder-tint)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">
            {content.body}
          </p>
          <div className="mt-8 rounded-md border border-black/10 bg-white/70 p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold">
              <FileJson className="size-4 text-[var(--builder-primary)]" />
              Current {network.name} inputs
            </div>
            <div className="flex flex-wrap gap-2">
              {network.builderInputs.map((input) => (
                <span key={input} className="rounded-md border border-black/10 bg-[var(--builder-surface)] px-3 py-2 text-sm font-medium text-black/65">
                  {input}
                </span>
              ))}
            </div>
          </div>
        </div>
        <div className="grid gap-4">
          {launchSteps.map((step, index) => (
            <div key={step.title} className="grid gap-4 rounded-md border border-black/10 bg-white/75 p-5 shadow-sm sm:grid-cols-[56px_1fr]">
              <div className="grid size-12 place-items-center rounded-md bg-[var(--builder-primary)] text-lg font-bold text-white">
                {index + 1}
              </div>
              <div>
                <h3 className="text-xl font-semibold">{step.title}</h3>
                <p className="mt-2 leading-7 text-black/60">{step.body}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function FlywheelSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "flywheel");
  const cycle = [
    "Member spends",
    "Rewards are generated",
    "Program receives revenue share",
    "Community programs grow",
    "Member benefits increase",
    "Engagement expands",
  ];

  return (
    <section className="bg-[var(--builder-secondary)] py-14 text-white sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-5 lg:grid-cols-[0.9fr_1.1fr] lg:gap-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-accent)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/68 sm:mt-6 sm:text-lg sm:leading-8">
            {content.body}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {cycle.map((item, index) => (
            <div key={item} className="rounded-md border border-white/12 bg-white/8 p-5">
              <div className="mb-5 flex items-center justify-between">
                <span className="grid size-10 place-items-center rounded-md bg-[var(--builder-primary)] text-sm font-bold text-white">
                  {index + 1}
                </span>
                <CircleDollarSign className="size-5 text-[var(--builder-accent)]" />
              </div>
              <p className="text-lg font-semibold">{item}</p>
              <p className="mt-2 text-sm leading-6 text-white/58">
                Generated for {network.name} from the network rules and reward model.
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function GivingAutomationSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "giving-automation");

  return (
    <section className="bg-[var(--builder-tint)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <SectionHeading
          eyebrow={content.eyebrow}
          title={content.title}
          body={content.body}
        />
        <div className="mt-8 grid gap-5 sm:mt-12 lg:grid-cols-2">
          <div className="rounded-md border border-black/10 bg-white/75 p-4 shadow-sm sm:p-6">
            <div className="mb-6 flex items-start justify-between gap-4 sm:mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">RoundUp giving</p>
                <h3 className="mt-2 text-2xl font-semibold sm:text-3xl">Small change. Massive transformation.</h3>
              </div>
              <HandCoins className="size-8 shrink-0 text-[var(--builder-primary)] sm:size-10" />
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <AmountBox label="Coffee purchase" value="$4.35" />
              <AmountBox label="Rounded to" value="$5.00" />
              <AmountBox label="To giving" value="$0.65" />
            </div>
            <div className="mt-6 flex flex-wrap gap-2">
              {["General Fund", "Missions", "Youth", "Building", "Special Causes"].map((fund) => (
                <span key={fund} className="rounded-md bg-[var(--builder-primary)]/10 px-3 py-2 text-sm font-semibold text-[var(--builder-primary)]">
                  {fund}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-black/10 bg-white/75 p-4 shadow-sm sm:p-6">
            <div className="mb-6 flex items-start justify-between gap-4 sm:mb-8">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">AutoTithing</p>
                <h3 className="mt-2 text-2xl font-semibold sm:text-3xl">Faithful giving made simple.</h3>
              </div>
              <QrCode className="size-8 shrink-0 text-[var(--builder-primary)] sm:size-10" />
            </div>
            <p className="leading-7 text-black/60">
              Set a rule once, then automate a percentage of income or spending, or a fixed weekly or monthly amount.
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              {["Consistency", "Transparency", "Simplicity", "More participation"].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-md border border-black/10 bg-[var(--builder-surface)] p-3">
                  <Check className="size-4 text-[var(--builder-primary)]" />
                  <span className="text-sm font-medium text-black/65">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function PortalSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "portal");

  return (
    <section id="portal" className="bg-[var(--builder-secondary)] py-14 text-white sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-5 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-accent)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">{content.title}</h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-white/68 sm:mt-6 sm:text-lg sm:leading-8">
            {content.body}
          </p>
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {network.adminTools.map((tool) => (
              <div key={tool} className="flex items-center gap-3 rounded-md border border-white/10 bg-white/8 p-3">
                <Check className="size-4 text-[var(--builder-accent)]" />
                <span className="text-sm font-medium text-white/82">{tool}</span>
              </div>
            ))}
          </div>
        </div>
        <DashboardMock network={network} />
      </div>
    </section>
  );
}

function FundManagementSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "fund-management");
  const funds = [
    ["Building Fund", "34%"],
    ["Missions", "22%"],
    ["Youth Ministry", "16%"],
    ["Community Outreach", "14%"],
    ["Disaster Relief", "8%"],
    ["Scholarships", "6%"],
  ];

  return (
    <section className="bg-[var(--builder-tint)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-5 lg:grid-cols-[1fr_1fr] lg:gap-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">
            {content.body}
          </p>
        </div>
        <div className="rounded-md border border-black/10 bg-white/75 p-4 shadow-sm sm:p-6">
          <div className="mb-5 flex items-center justify-between gap-3">
            <p className="font-semibold">Dedicated funds</p>
            <span className="shrink-0 rounded-md bg-[var(--builder-primary)]/10 px-3 py-1 text-xs font-bold text-[var(--builder-primary)]">
              {network.name}
            </span>
          </div>
          <div className="space-y-4">
            {funds.map(([label, value]) => (
              <div key={label}>
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-medium">{label}</span>
                  <span className="text-black/50">{value}</span>
                </div>
                <div className="h-2 rounded-full bg-black/10">
                  <div className="h-2 rounded-full bg-[var(--builder-primary)]" style={{ width: value }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function DashboardMock({ network }: { network: CardNetworkConfig }) {
  return (
    <div className="min-w-0 rounded-md border border-white/12 bg-white/10 p-3 shadow-2xl backdrop-blur sm:p-4">
      <div className="rounded-md bg-[var(--builder-tint)] text-[var(--builder-ink)]">
        <div className="flex items-center justify-between gap-3 border-b border-black/10 p-3 sm:p-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold">{network.dashboardTitle}</p>
            <p className="mt-1 text-xs text-black/50">Live program overview</p>
          </div>
          <div className="grid size-9 shrink-0 place-items-center rounded-md bg-[var(--builder-primary)] text-white">
            <BarChart3 className="size-4" />
          </div>
        </div>
        <div className="grid gap-3 p-3 sm:grid-cols-3 sm:p-4">
          {network.portalMetrics.map((metric) => (
            <div key={metric.label} className="rounded-md border border-black/10 bg-white p-3 sm:p-4">
              <p className="text-xs font-medium text-black/50">{metric.label}</p>
              <p className="mt-2 text-xl font-semibold sm:text-2xl">{metric.value}</p>
              <p className="mt-1 text-xs font-bold text-[var(--builder-primary)]">{metric.delta}</p>
            </div>
          ))}
        </div>
        <div className="grid gap-3 p-3 pt-0 sm:p-4 sm:pt-0 lg:grid-cols-[1fr_220px]">
          <div className="rounded-md border border-black/10 bg-white p-3 sm:p-4">
            <div className="mb-4 flex items-center justify-between gap-3">
              <p className="text-sm font-semibold">Campaign performance</p>
              <span className="shrink-0 text-xs font-medium text-black/45">This month</span>
            </div>
            <div className="flex h-32 items-end gap-1.5 sm:h-44 sm:gap-2">
              {[42, 64, 51, 78, 58, 91, 73, 86, 68, 96, 84, 102].map((height, index) => (
                <div key={`${height}-${index}`} className="flex-1 rounded-t-sm bg-[var(--builder-primary)]/20">
                  <div className="mt-auto rounded-t-sm bg-[var(--builder-primary)]" style={{ height: `${height}%` }} />
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-md border border-black/10 bg-white p-3 sm:p-4">
            <p className="text-sm font-semibold">Modules</p>
            <div className="mt-4 space-y-3">
              {["Rewards", "Members", "Cards", "Partners"].map((module) => (
                <div key={module} className="flex items-center justify-between text-sm">
                  <span>{module}</span>
                  <span className="rounded-md bg-[var(--builder-primary)]/10 px-2 py-1 text-xs font-bold text-[var(--builder-primary)]">On</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function MemberAppSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "member-app");

  return (
    <section id="app" className="bg-[var(--builder-surface)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-5 lg:grid-cols-[430px_1fr] lg:gap-12">
        <PhoneMock network={network} />
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-2xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">{content.title}</h2>
          <p className="mt-5 max-w-2xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">{content.body}</p>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {network.memberBenefits.map((benefit, index) => (
              <FeatureBlock
                key={benefit}
                icon={[WalletCards, Gift, Bell, LockKeyhole][index] ?? WalletCards}
                title={benefit}
                body="Generated from the network configuration and presented in the branded member experience."
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function PhoneMock({ network }: { network: CardNetworkConfig }) {
  const appTiles = [
    { label: network.name, icon: Home, active: true },
    { label: "Giving", icon: CircleDollarSign },
    { label: "Rewards", icon: Gift },
    { label: "Partners", icon: Store },
    { label: "Discounts", icon: BadgePercentIcon },
    { label: "Updates", icon: Bell },
  ];

  return (
    <div className="mx-auto w-full max-w-[330px] rounded-[34px] bg-black p-2.5 shadow-[0_26px_70px_rgba(0,0,0,0.28)] sm:max-w-[370px] sm:rounded-[38px] sm:p-3">
      <div className="relative overflow-hidden rounded-[27px] bg-white sm:rounded-[31px]">
        <div className="absolute left-1/2 top-3 z-20 h-7 w-24 -translate-x-1/2 rounded-full bg-black sm:w-28" />
        <div className="bg-[linear-gradient(160deg,var(--builder-card)_0%,var(--builder-card-glow)_58%,var(--builder-card)_100%)] px-5 pb-5 pt-5 text-white sm:px-6">
          <div className="relative z-10 flex items-center justify-between text-xs font-bold">
            <span>10:47</span>
            <div className="flex items-center gap-1.5">
              <Signal className="size-3.5" />
              <Wifi className="size-3.5" />
              <Battery className="size-4" />
            </div>
          </div>

          <div className="relative z-10 mt-5 flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <LogoMark network={network} className="size-11 rounded-xl bg-black text-white" imageClassName="size-full" />
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white/85">Your {network.name} Rewards</p>
                <p className="mt-0.5 text-2xl font-bold leading-none">$0.00</p>
              </div>
            </div>
            <MoreHorizontal className="mt-2 size-5 shrink-0 text-white/80" />
          </div>

          <div className="relative z-10 mt-4">
            <CardMockupMini network={network} />
          </div>

          <div className="mt-3 flex justify-center gap-1.5">
            <span className="h-1.5 w-5 rounded-full bg-white" />
            <span className="size-1.5 rounded-full bg-white/45" />
            <span className="size-1.5 rounded-full bg-white/45" />
          </div>

          <div className="mt-4 grid grid-cols-2 gap-4 px-7">
            <button className="flex flex-col items-center gap-2 text-center text-xs font-semibold" type="button">
              <span className="grid size-12 place-items-center rounded-full bg-white/18 text-white backdrop-blur">
                <Send className="size-5" />
              </span>
              Send an mCard
            </button>
            <button className="flex flex-col items-center gap-2 text-center text-xs font-semibold" type="button">
              <span className="grid size-12 place-items-center rounded-full bg-white/18 text-white backdrop-blur">
                <Banknote className="size-5" />
              </span>
              Manage Money
            </button>
          </div>
        </div>

        <div className="-mt-1 rounded-t-[24px] bg-white px-5 pb-4 pt-3 shadow-[0_-10px_24px_rgba(0,0,0,0.08)]">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl font-bold">Apps</h3>
            <button className="text-sm font-semibold text-[#4f46e5]" type="button">
              Add
            </button>
          </div>

          <div className="grid grid-cols-4 gap-x-4 gap-y-5">
            {appTiles.map((tile) => {
              const Icon = tile.icon;
              return (
                <button className="min-w-0 text-center" key={tile.label} type="button">
                  <span
                    className={cn(
                      "mx-auto grid size-14 place-items-center rounded-2xl text-white shadow-sm",
                      tile.active
                        ? "bg-black ring-2 ring-[#f053ff] ring-offset-2"
                        : tile.label === "Giving"
                          ? "bg-[#ff6a00]"
                          : tile.label === "Rewards"
                            ? "bg-[#171717]"
                            : tile.label === "Partners"
                              ? "bg-[#3b2b8f]"
                              : tile.label === "Discounts"
                                ? "bg-[#12c99b]"
                                : "bg-[#28379a]",
                    )}
                  >
                    {tile.active && network.logoImage ? (
                      <Image
                        alt={`${network.name} app`}
                        className="size-8 object-contain"
                        height={40}
                        src={network.logoImage}
                        unoptimized
                        width={40}
                      />
                    ) : (
                      <Icon className="size-6" />
                    )}
                  </span>
                  <span className="mt-2 block truncate text-[11px] font-medium text-black/80">{tile.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-5 border-t border-black/10 bg-white px-3 pb-3 pt-2">
          {[
            { label: "Apps", icon: Grid3X3, active: true },
            { label: "Accounts", icon: WalletCards },
            { label: "", icon: LinkMarkIcon, center: true },
            { label: "History", icon: History },
            { label: "Profile", icon: User },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={cn(
                  "flex flex-col items-center justify-end gap-1 text-[10px]",
                  item.active ? "text-black" : "text-black/42",
                  item.center ? "-mt-7" : "",
                )}
                key={item.label || "home"}
                type="button"
              >
                <span
                  className={cn(
                    "grid place-items-center",
                    item.center
                      ? "size-14 rounded-full bg-black text-white shadow-lg ring-4 ring-white"
                      : "size-6",
                  )}
                >
                  <Icon className={item.center ? "size-6" : "size-5"} />
                </span>
                {item.label ? <span>{item.label}</span> : <span className="h-3" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function BadgePercentIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path d="M9 9h.01M15 15h.01M16 8l-8 8" stroke="currentColor" strokeLinecap="round" strokeWidth="2" />
      <path
        d="M12 3.5l1.8 1.3 2.2-.1.8 2.1 2 1-.5 2.2 1 2-1.7 1.5-.4 2.2-2.2.4-1.5 1.7-2-1-2.2.5-1-2-2.1-.8.1-2.2L5 12l1.3-1.8-.1-2.2 2.1-.8 1-2 2.2.5L12 3.5z"
        stroke="currentColor"
        strokeLinejoin="round"
        strokeWidth="1.8"
      />
    </svg>
  );
}

function LinkMarkIcon({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" viewBox="0 0 24 24">
      <path d="M8.2 12l3.8-3.8L15.8 12 12 15.8 8.2 12z" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" />
      <path d="M2.8 12l3.8-3.8L10.4 12l-3.8 3.8L2.8 12zM13.6 12l3.8-3.8 3.8 3.8-3.8 3.8-3.8-3.8z" stroke="currentColor" strokeLinejoin="round" strokeWidth="2" />
    </svg>
  );
}

function CardMockupMini({ network }: { network: CardNetworkConfig }) {
  const isLightCard = isLightCardBackground(network);

  return (
    <div
      className={cn(
        "relative aspect-[1.62/1] overflow-hidden rounded-xl bg-[var(--builder-card)] bg-cover bg-center p-4 shadow-xl",
        isLightCard ? "text-black/75" : "text-white",
      )}
      style={getCardBackgroundStyle(network)}
    >
      <div className="absolute inset-0 bg-[linear-gradient(135deg,rgba(0,0,0,0.04),rgba(0,0,0,0.18))]" />
      <div className="relative flex h-full flex-col justify-between">
        <div className="flex items-start justify-between">
          <LogoMark
            network={network}
            className={cn("size-9 rounded-lg", isLightCard ? "bg-white/65 text-black/70" : "bg-black/18 text-white")}
            imageClassName="size-full"
          />
          <CreditCard className={cn("size-8", isLightCard ? "text-black/65" : "text-white/85")} />
        </div>
        <div>
          <p className={cn("mb-2 text-right text-[10px]", isLightCard ? "text-black/50" : "text-white/72")}>{network.cardLabel}</p>
          <div className="flex items-end justify-between gap-3">
            <p className={cn("text-base font-semibold tracking-[0.32em]", isLightCard ? "text-black/75" : "text-white")}>•••• •••• ••••</p>
            <p className={cn("text-lg font-semibold tracking-[0.22em]", isLightCard ? "text-black/80" : "text-white")}>{network.lastFour}</p>
          </div>
          <div className="mt-3 flex justify-end -space-x-2">
            <span className="block size-8 rounded-full bg-[#ff4b32]" />
            <span className="block size-8 rounded-full bg-[#ffad38]" />
          </div>
        </div>
      </div>
    </div>
  );
}

function LogoMark({
  network,
  className,
  imageClassName,
}: {
  network: CardNetworkConfig;
  className?: string;
  imageClassName?: string;
}) {
  return (
    <div
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-md bg-[var(--builder-secondary)] text-xs font-bold text-white shadow-sm",
        className,
      )}
    >
      {network.logoImage ? (
        <Image
          alt={`${network.name} logo`}
          className={cn("object-contain p-1.5", imageClassName)}
          height={64}
          src={network.logoImage}
          unoptimized
          width={96}
        />
      ) : (
        network.logoMark
      )}
    </div>
  );
}

function getCardBackgroundStyle(network: CardNetworkConfig): CSSProperties {
  if (network.cardBackgroundImage) {
    return {
      backgroundImage: `linear-gradient(135deg, rgba(0, 0, 0, 0.22), rgba(0, 0, 0, 0.1)), url("${network.cardBackgroundImage}")`,
    };
  }

  const preset = cardBackgroundPresets.find((item) => item.id === network.cardBackgroundStyle);
  return preset ? { backgroundImage: preset.preview } : {};
}

function isLightCardBackground(network: CardNetworkConfig) {
  return (
    !network.cardBackgroundImage &&
    Boolean(network.cardBackgroundStyle) &&
    ["aurora", "violet-token", "pink-haze", "white-mark"].includes(network.cardBackgroundStyle ?? "")
  );
}

function RewardsSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "rewards");

  return (
    <section id="rewards" className="bg-[var(--builder-tint)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto max-w-7xl px-4 sm:px-5">
        <SectionHeading
          eyebrow={content.eyebrow}
          title={content.title}
          body={content.body}
        />
        <div className="mt-8 grid gap-4 sm:mt-12 lg:grid-cols-3 lg:gap-5">
          {network.offers.map((offer) => (
            <article key={offer.title} className="rounded-md border border-black/10 bg-white/75 p-4 shadow-sm sm:p-6">
              <div className="mb-6 flex items-center justify-between sm:mb-8">
                <div className="grid size-11 place-items-center rounded-md bg-[var(--builder-primary)]/10 text-[var(--builder-primary)]">
                  <HandCoins className="size-5" />
                </div>
                <p className="text-3xl font-semibold text-[var(--builder-primary)] sm:text-4xl">{offer.value}</p>
              </div>
              <h3 className="text-xl font-semibold sm:text-2xl">{offer.title}</h3>
              <p className="mt-4 leading-7 text-black/60">{offer.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

function JoinSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "join");

  return (
    <section className="bg-[var(--builder-surface)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-5 lg:grid-cols-[0.8fr_1.2fr] lg:gap-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">{content.body}</p>
        </div>
        <div className="grid gap-5 md:grid-cols-2">
          <div className="rounded-md border border-black/10 bg-white/75 p-4 shadow-sm sm:p-6">
            <div className="mb-6 grid size-12 place-items-center rounded-md bg-[var(--builder-primary)]/10 text-[var(--builder-primary)]">
              <Users className="size-6" />
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)]">For Members</p>
            <h3 className="mt-3 text-xl font-semibold sm:text-2xl">Join your community in seconds.</h3>
            <div className="mt-6 space-y-3">
              {["Give and contribute in one tap", "Earn rewards on everyday spending", "Set up RoundUp and AutoTithing", "See your impact in real time"].map((item) => (
                <div key={item} className="flex items-center gap-3 text-sm text-black/70">
                  <Check className="size-4 text-[var(--builder-primary)]" />
                  {item}
                </div>
              ))}
            </div>
            <Button className="mt-7 bg-[var(--builder-primary)] text-white hover:bg-[var(--builder-primary)]/90">
              Sign up as a Member
              <ArrowRight />
            </Button>
          </div>
          <div className="rounded-md border border-black/10 bg-[var(--builder-secondary)] p-4 text-white shadow-sm sm:p-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--builder-accent)]">
              One community. One platform. Unlimited potential.
            </p>
            <h3 className="mt-3 text-2xl font-semibold sm:text-3xl">The future of community finance</h3>
            <div className="mt-8 grid gap-5">
              <MiniList title="For members" items={["Better rewards", "Easier giving", "Greater engagement"]} />
              <MiniList title="For organizations" items={["Unified operations", "Lower costs", "New recurring revenue"]} />
              <MiniList title="For communities" items={["Stronger connections", "Economic empowerment", "Shared prosperity"]} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function ConfigSection({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "config");

  return (
    <section className="bg-[var(--builder-surface)] py-14 sm:py-20 lg:py-24">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-5 lg:grid-cols-[1fr_420px] lg:gap-12">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-primary)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-3xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-3xl text-base leading-7 text-black/60 sm:mt-6 sm:text-lg sm:leading-8">{content.body}</p>
          <div className="mt-8 grid gap-4 sm:mt-10 md:grid-cols-2 md:gap-5">
            <ConfigPanel icon={LayoutTemplate} title="Generated surfaces" items={surfaces.map((surface) => surface.label)} />
            <ConfigPanel icon={Building2} title="Admin capabilities" items={network.adminTools} />
            <ConfigPanel icon={WalletCards} title="Member capabilities" items={network.memberBenefits} />
            <ConfigPanel icon={Palette} title="Brand tokens" items={Object.keys(network.colors)} />
          </div>
        </div>
        <div className="min-w-0 rounded-md border border-black/10 bg-[var(--builder-secondary)] p-4 text-white shadow-xl sm:p-5">
          <div className="mb-5 flex min-w-0 items-center gap-2 text-sm font-semibold">
            <FileJson className="size-4 text-[var(--builder-accent)]" />
            <span className="truncate">{network.name}.network.json</span>
          </div>
          <pre className="theme-scrollbar overflow-x-auto rounded-md bg-black/25 p-3 text-[11px] leading-6 text-white/75 sm:p-4 sm:text-xs">
{`{
  "name": "${network.name}",
  "vertical": "${network.vertical}",
  "audience": "${network.audience}",
  "surfaces": ["landing", "portal", "app"],
  "card": {
    "label": "${network.cardLabel}",
    "lastFour": "${network.lastFour}"
  },
  "primaryColor": "${network.colors.primary}"
}`}
          </pre>
          <div className="mt-5 grid grid-cols-2 gap-2 min-[380px]:grid-cols-4">
            {Object.entries(network.colors).map(([name, color]) => (
              <div key={name}>
                <div className="h-10 rounded-md border border-white/20" style={{ backgroundColor: color }} />
                <p className="mt-1 truncate text-[10px] text-white/55">{name}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function FinalCta({ network }: { network: CardNetworkConfig }) {
  const content = getPageSectionContent(network, "final-cta");

  return (
    <section className="bg-[var(--builder-secondary)] py-14 text-white sm:py-20">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-7 px-4 sm:px-5 lg:flex-row lg:items-center lg:gap-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.22em] text-[var(--builder-accent)]">{content.eyebrow}</p>
          <h2 className="mt-4 max-w-3xl text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">
            {content.title}
          </h2>
          <p className="mt-5 max-w-3xl text-base leading-7 text-white/68 sm:mt-6 sm:text-lg sm:leading-8">{content.body}</p>
        </div>
        <div className="flex w-full flex-col gap-3 min-[380px]:flex-row lg:w-auto">
          <Button className="h-11 bg-[var(--builder-primary)] px-4 text-sm text-white hover:bg-[var(--builder-primary)]/90 sm:h-12 sm:px-6 sm:text-base">
            {network.primaryCta}
            <ArrowRight />
          </Button>
          <Button variant="outline" className="h-11 border-white/30 bg-white/5 px-4 text-sm text-white hover:bg-white/10 hover:text-white sm:h-12 sm:px-6 sm:text-base">
            Export Config
          </Button>
        </div>
      </div>
    </section>
  );
}

function SectionHeading({ eyebrow, title, body }: { eyebrow: string; title: string; body: string }) {
  return (
    <div className="max-w-3xl">
      <div className="mb-4 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.18em] text-[var(--builder-primary)] sm:mb-5 sm:text-xs sm:tracking-[0.22em]">
        <span className="h-px w-8 bg-[var(--builder-primary)] sm:w-10" />
        {eyebrow}
      </div>
      <h2 className="text-3xl font-semibold leading-tight sm:text-4xl md:text-6xl">{title}</h2>
      <p className="mt-5 text-base leading-7 text-black/60 sm:text-lg sm:leading-8">{body}</p>
    </div>
  );
}

function FeatureBlock({ icon: Icon, title, body }: { icon: LucideIcon; title: string; body: string }) {
  return (
    <article className="rounded-md border border-black/10 bg-white/70 p-4 shadow-sm sm:p-6">
      <div className="mb-5 grid size-11 place-items-center rounded-md bg-[var(--builder-primary)]/10 text-[var(--builder-primary)] sm:mb-6 sm:size-12">
        <Icon className="size-5 sm:size-6" />
      </div>
      <h3 className="text-lg font-semibold sm:text-xl">{title}</h3>
      <p className="mt-3 leading-7 text-black/60">{body}</p>
    </article>
  );
}

function MiniPoint({ title, body }: { title: string; body: string }) {
  return (
    <div>
      <p className="font-semibold">{title}</p>
      <p className="mt-2 text-sm leading-6 text-black/58">{body}</p>
    </div>
  );
}

function AmountBox({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-black/10 bg-[var(--builder-surface)] p-4">
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-black/45">{label}</p>
      <p className="mt-2 text-2xl font-semibold sm:text-3xl">{value}</p>
    </div>
  );
}

function MiniList({ title, items }: { title: string; items: string[] }) {
  return (
    <div>
      <p className="font-semibold uppercase tracking-[0.14em] text-[var(--builder-accent)]">{title}</p>
      <div className="mt-3 space-y-1.5 text-white/72">
        {items.map((item) => (
          <p key={item}>{item}</p>
        ))}
      </div>
    </div>
  );
}

function ConfigPanel({
  icon: Icon,
  title,
  items,
}: {
  icon: LucideIcon;
  title: string;
  items: string[];
}) {
  return (
    <div className="rounded-md border border-black/10 bg-white/75 p-4 shadow-sm sm:p-5">
      <div className="mb-5 flex items-center gap-3">
        <div className="grid size-10 place-items-center rounded-md bg-[var(--builder-primary)]/10 text-[var(--builder-primary)]">
          <Icon className="size-5" />
        </div>
        <h3 className="font-semibold">{title}</h3>
      </div>
      <div className="space-y-3">
        {items.map((item) => (
          <div key={item} className="flex items-center gap-3 text-sm text-black/70">
            <Check className="size-4 text-[var(--builder-primary)]" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
