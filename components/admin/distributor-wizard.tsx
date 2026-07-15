"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BadgePercent,
  Banknote,
  Battery,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Church,
  CircleDollarSign,
  CreditCard,
  ExternalLink,
  Gift as GiftIcon,
  Globe2,
  GraduationCap,
  Grid3X3,
  History,
  HeartHandshake,
  Home,
  Hotel,
  Lock,
  Mail,
  MoreHorizontal,
  Palette,
  Send,
  Settings2,
  ShieldCheck,
  Signal,
  Sparkles,
  Store,
  Tag,
  Trophy,
  User,
  UsersRound,
  WalletCards,
  Wifi,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardPreview } from "@/components/shared/card-preview";
import {
  createPrototypeDistributor,
  createdDistributorsStorageKey,
  normalizeDistributorSlug,
  prototypeDistributorStateStorageKey,
  type CreatedDistributorRecord,
} from "@/lib/network-builder/prototype-created-distributors";
import { routes } from "@/lib/network-builder/routes";
import type { CardProduct, Distributor, DistributorType } from "@/lib/network-builder/types";
import { cn } from "@/lib/utils";

type WizardStep = {
  label: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

const steps: WizardStep[] = [
  {
    label: "Identity",
    title: "Name the distributor workspace",
    description: "Set the public identity, owner contact, and vertical before the setup is handed off.",
    icon: Building2,
  },
  {
    label: "Card",
    title: "Shape the first card",
    description: "Pick the card name and brand colors that will carry into the portal and app surfaces.",
    icon: CreditCard,
  },
  {
    label: "Features",
    title: "Enable launch features",
    description: "Choose the capabilities this distributor receives on day one.",
    icon: Settings2,
  },
  {
    label: "Terms",
    title: "Tune card benefits",
    description: "Use quick benefit toggles and sliders to define the first perks package for this distributor card.",
    icon: ShieldCheck,
  },
  {
    label: "Review",
    title: "Provision and prepare invite",
    description: "Review the launch package before creating the distributor shell.",
    icon: CheckCircle2,
  },
];

const distributorTypes = [
  { value: "retail", label: "Retail", description: "Stores, cafes, local merchants", icon: Store },
  { value: "hospitality", label: "Hospitality", description: "Hotels, venues, restaurants", icon: Hotel },
  { value: "membership", label: "Membership", description: "Clubs and communities", icon: UsersRound },
  { value: "nonprofit", label: "Nonprofit", description: "Donors, volunteers, supporters", icon: HeartHandshake },
  { value: "church", label: "Church", description: "Congregations and ministries", icon: Church },
  { value: "school", label: "School", description: "Students, families, alumni", icon: GraduationCap },
  { value: "sports_team", label: "Sports Team", description: "Fans, members, boosters", icon: Trophy },
] satisfies {
  value: DistributorType;
  label: string;
  description: string;
  icon: LucideIcon;
}[];

const colorPresets = [
  { label: "Evergreen", primary: "#1f4d46", secondary: "#2f9a8f", accent: "#f2c94c" },
  { label: "Civic", primary: "#1f3a5f", secondary: "#3b82f6", accent: "#f59e0b" },
  { label: "Coral", primary: "#3f2b3d", secondary: "#d65a45", accent: "#f7b267" },
  { label: "Slate", primary: "#27272a", secondary: "#64748b", accent: "#22c55e" },
];

const termDefaults = {
  expiry: "Rewards expire 12 months after issue.",
  redemption: "Earn 3% back on eligible purchases.",
  notes: "Bonus campaigns can be configured monthly.",
};

const moduleCatalog = [
  {
    key: "campaigns",
    label: "Campaigns",
    description: "Create timed reward campaigns for segments and launch windows.",
    category: "Growth",
    entitled: true,
    enabled: true,
  },
  {
    key: "messages",
    label: "Messages",
    description: "Send updates, announcements, and campaign reminders.",
    category: "Engagement",
    entitled: true,
    enabled: true,
  },
  {
    key: "round-up",
    label: "Round-up",
    description: "Let cardholders round up eligible purchases toward causes or goals.",
    category: "Money movement",
    entitled: true,
    enabled: false,
  },
  {
    key: "reports",
    label: "Reports",
    description: "Give operators access to performance, transaction, and engagement reports.",
    category: "Analytics",
    entitled: true,
    enabled: true,
  },
];

const marketplaceApps = [
  {
    key: "home",
    label: "Home",
    description: "The distributor-branded hub app that anchors the supporter experience.",
    category: "Core",
    color: "#111111",
    icon: Home,
  },
  {
    key: "giving",
    label: "Giving",
    description: "Campaign giving, donation flows, and fund designations.",
    category: "Money movement",
    color: "#ff6a1a",
    icon: CircleDollarSign,
  },
  {
    key: "rewards",
    label: "Rewards",
    description: "Rewards balance, redemptions, and supporter incentives.",
    category: "Engagement",
    color: "#171717",
    icon: GiftIcon,
  },
  {
    key: "partners",
    label: "Partners",
    description: "Partner directory, local offers, and marketplace discovery.",
    category: "Commerce",
    color: "#4f2ea3",
    icon: Store,
  },
  {
    key: "discounts",
    label: "Discounts",
    description: "Supporter discounts, coupons, and limited-time savings.",
    category: "Commerce",
    color: "#24c7a1",
    icon: Tag,
  },
  {
    key: "updates",
    label: "Updates",
    description: "News, announcements, and app notification center.",
    category: "Messaging",
    color: "#34369a",
    icon: Bell,
  },
  {
    key: "wallet",
    label: "Wallet",
    description: "Apple and Google Wallet access for issued cards.",
    category: "Cardholder app",
    color: "#0f766e",
    icon: WalletCards,
  },
  {
    key: "qr-checkout",
    label: "QR Pay",
    description: "QR code payment and checkout surfaces.",
    category: "Transactions",
    color: "#2563eb",
    icon: Grid3X3,
  },
  {
    key: "boosts",
    label: "Boosts",
    description: "Timed campaigns and targeted supporter activation.",
    category: "Growth",
    color: "#db2777",
    icon: Send,
  },
] satisfies {
  key: string;
  label: string;
  description: string;
  category: string;
  color: string;
  icon: LucideIcon;
}[];

const benefitModules = [
  {
    key: "cashback",
    title: "Cashback",
    description: "Reward card spend with percentage cashback at selected merchants.",
    icon: BadgePercent,
  },
  {
    key: "loyalty",
    title: "Loyalty",
    description: "Unlock visit, streak, and tier benefits that encourage repeat engagement.",
    icon: Trophy,
  },
  {
    key: "points",
    title: "Points",
    description: "Award points by spend, merchant category, or promotional moments.",
    icon: Sparkles,
  },
] satisfies {
  key: "cashback" | "loyalty" | "points";
  title: string;
  description: string;
  icon: LucideIcon;
}[];

export function DistributorWizard() {
  const [step, setStep] = useState(0);
  const [previewMode, setPreviewMode] = useState<"card" | "app">("card");
  const [name, setName] = useState("Atlas Coffee Collective");
  const [slug, setSlug] = useState("atlas-coffee");
  const [ownerEmail, setOwnerEmail] = useState("owner@atlascoffee.example");
  const [type, setType] = useState<Distributor["type"]>("retail");
  const [primary, setPrimary] = useState("#1f4d46");
  const [secondary, setSecondary] = useState("#2f9a8f");
  const [accent, setAccent] = useState("#f2c94c");
  const [cardLabel, setCardLabel] = useState("Atlas Rewards");
  const [cashbackEnabled, setCashbackEnabled] = useState(true);
  const [loyaltyEnabled, setLoyaltyEnabled] = useState(true);
  const [pointsEnabled, setPointsEnabled] = useState(true);
  const [cashbackRate, setCashbackRate] = useState(5);
  const [loyaltyVisits, setLoyaltyVisits] = useState(3);
  const [pointsMultiplier, setPointsMultiplier] = useState(2);
  const [merchantSlots, setMerchantSlots] = useState(3);
  const [enabledModules, setEnabledModules] = useState(
    () => new Set(moduleCatalog.filter((module) => module.enabled).map((module) => module.key)),
  );
  const [selectedApps, setSelectedApps] = useState(
    () => new Set(["home", "rewards", "partners", "wallet"]),
  );
  const [provisionedSlug, setProvisionedSlug] = useState<string | null>(null);

  const activeStep = steps[step];
  const progress = Math.round(((step + 1) / steps.length) * 100);
  const selectedType = distributorTypes.find((item) => item.value === type) ?? distributorTypes[0];
  const entitledModuleCount = moduleCatalog.filter((module) => module.entitled).length;
  const selectedMarketplaceApps = marketplaceApps.filter((app) => selectedApps.has(app.key));
  const activeBenefitCount = [cashbackEnabled, loyaltyEnabled, pointsEnabled].filter(Boolean).length;
  const redemption = cashbackEnabled
    ? `Earn ${cashbackRate}% back at up to ${merchantSlots} eligible merchants.`
    : pointsEnabled
      ? `Earn ${pointsMultiplier}x points on eligible purchases.`
      : "Card benefits can be enabled before launch.";
  const expiry = loyaltyEnabled
    ? `Loyalty rewards unlock after ${loyaltyVisits} eligible visits and reset each campaign season.`
    : termDefaults.expiry;
  const notes = [
    cashbackEnabled ? `${cashbackRate}% cashback campaign ready for launch.` : null,
    loyaltyEnabled ? `${loyaltyVisits}-visit loyalty reward enabled.` : null,
    pointsEnabled ? `${pointsMultiplier}x points moments enabled.` : null,
  ].filter(Boolean).join(" ");

  const previewCard = useMemo<CardProduct>(() => ({
    id: "preview-card",
    distributorId: "preview",
    name: `${name || "Distributor"} Card`,
    design: {
      label: cardLabel || "Rewards Card",
      numberPreview: "4918  2304  7780",
      gradientFrom: primary,
      gradientTo: secondary,
      textColor: "#ffffff",
    },
    terms: {
      expiry,
      redemption,
      notes,
    },
  }), [cardLabel, expiry, name, notes, primary, redemption, secondary]);

  function goToStep(nextStep: number) {
    const boundedStep = Math.max(0, Math.min(steps.length - 1, nextStep));
    setStep(boundedStep);
    if (boundedStep === 2) {
      setPreviewMode("app");
    }
  }

  function toggleFeature(key: string) {
    setEnabledModules((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function toggleApp(key: string) {
    if (key === "home") return;

    setSelectedApps((current) => {
      const next = new Set(current);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  function applyPreset(preset: (typeof colorPresets)[number]) {
    setPrimary(preset.primary);
    setSecondary(preset.secondary);
    setAccent(preset.accent);
  }

  function provisionDistributor() {
    const normalizedSlug = normalizeDistributorSlug(slug);
    const record = createPrototypeDistributor({
      accent,
      cardLabel,
      name,
      ownerEmail,
      primary,
      secondary,
      slug: normalizedSlug,
      type,
    });
    const nextRecord: CreatedDistributorRecord = {
      ...record,
      state: {
        ...record.state,
        card: {
          ...record.state.card,
          terms: {
            expiry,
            redemption,
            notes,
          },
        },
        features: record.state.features.map((feature) => ({
          ...feature,
          enabled: enabledModules.has(feature.key),
        })),
      },
    };

    saveCreatedDistributor(nextRecord);
    setProvisionedSlug(normalizedSlug);
  }

  if (provisionedSlug) {
    return (
      <DistributorProvisionSuccess
        appCount={selectedMarketplaceApps.length}
        cardLabel={cardLabel}
        distributorName={name}
        moduleCount={enabledModules.size}
        ownerEmail={ownerEmail}
        slug={provisionedSlug}
        typeLabel={selectedType.label}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <div className="sticky top-0 z-20 border-b border-[var(--app-border)] bg-white px-4 py-4 sm:px-6">
        <div className="grid items-center gap-4 lg:grid-cols-[minmax(0,1fr)_360px_minmax(0,1fr)]">
          <div className="min-w-0 justify-self-start">
            <h1 className="text-2xl font-semibold text-zinc-950">New Distributor</h1>
            <div className="mt-2 flex items-center gap-2 text-sm font-medium text-zinc-500">
              <span>Step {step + 1} of {steps.length}</span>
              <ChevronRight className="size-4" />
              <span className="truncate text-zinc-900">{activeStep.label}</span>
            </div>
          </div>

          <div className="w-full">
            <div className="flex items-center justify-between text-xs font-medium text-zinc-500">
              <span>Provisioning progress</span>
              <span>{progress}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-200">
              <div className="h-full rounded-full bg-zinc-950 transition-all duration-300" style={{ width: `${progress}%` }} />
            </div>
          </div>

          <Button asChild variant="outline" className="justify-self-start lg:justify-self-end">
            <Link href={routes.distributors}>
              <X className="size-4" />
              Close setup
            </Link>
          </Button>
        </div>
      </div>

      <div className="grid flex-1 lg:grid-cols-[260px_minmax(0,1fr)_380px]">
        <nav className="border-b border-[var(--app-border)] bg-white p-3 sm:p-4 lg:border-b-0 lg:border-r">
          <div className="grid gap-2 sm:grid-cols-5 lg:grid-cols-1">
            {steps.map((item, index) => {
              const Icon = item.icon;
              const isActive = index === step;
              const isComplete = index < step;

              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => goToStep(index)}
                  className={cn(
                    "flex min-h-16 items-center gap-3 rounded-md border px-3 py-3 text-left transition-colors",
                    isActive
                      ? "border-zinc-950 bg-zinc-950 text-white shadow-sm"
                      : "border-transparent text-zinc-600 hover:border-zinc-200 hover:bg-zinc-50",
                  )}
                  aria-current={isActive ? "step" : undefined}
                >
                  <span
                    className={cn(
                      "grid size-9 shrink-0 place-items-center rounded-md border",
                      isActive
                        ? "border-white/20 bg-white/10 text-white"
                        : isComplete
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-zinc-200 bg-white text-zinc-500",
                    )}
                  >
                    {isComplete ? <Check className="size-4" /> : <Icon className="size-4" />}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold">{item.label}</span>
                    <span className={cn("hidden text-xs sm:block lg:block", isActive ? "text-white/70" : "text-zinc-500")}>
                      {isComplete ? "Complete" : index === step ? "In progress" : "Pending"}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </nav>

        <main className="min-w-0 bg-white p-4 sm:p-6 lg:p-8">
          <div className={cn("mx-auto w-full", step === 2 ? "max-w-4xl" : "max-w-2xl")}>
          <div className="mb-6">
            <h2 className="text-xl font-semibold text-zinc-950">{activeStep.title}</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600">{activeStep.description}</p>
          </div>

          {step === 0 ? (
            <div className="grid gap-5">
              <div className="grid gap-4">
                <Field label="Distributor name">
                  <Input value={name} onChange={(event) => setName(event.target.value)} />
                </Field>
                <Field label="Public slug">
                  <Input value={slug} onChange={(event) => setSlug(event.target.value)} />
                </Field>
                <Field label="Owner email">
                  <Input type="email" value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} />
                </Field>
                <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
                    <Mail className="size-4 text-zinc-500" />
                    Invitation handoff
                  </div>
                  <p className="mt-2 text-sm leading-6 text-zinc-600">
                    The owner receives the claim link after provisioning. Until then, the Partner Admin owns this setup.
                  </p>
                </div>
              </div>

              <div>
                <div className="mb-3 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950">Distributor type</p>
                    <p className="mt-1 text-sm text-zinc-500">This sets the default language, navigation, and engagement modules.</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {distributorTypes.map((option) => {
                    const Icon = option.icon;
                    const isSelected = type === option.value;

                    return (
                      <button
                        key={option.value}
                        type="button"
                        onClick={() => setType(option.value)}
                        className={cn(
                          "flex min-h-24 items-start gap-3 rounded-md border bg-white p-3 text-left transition-colors",
                          isSelected ? "border-zinc-950 shadow-sm" : "border-zinc-200 hover:border-zinc-400",
                        )}
                      >
                        <span className={cn("grid size-9 shrink-0 place-items-center rounded-md", isSelected ? "bg-zinc-950 text-white" : "bg-zinc-100 text-zinc-600")}>
                          <Icon className="size-4" />
                        </span>
                        <span>
                          <span className="block text-sm font-semibold text-zinc-950">{option.label}</span>
                          <span className="mt-1 block text-sm leading-5 text-zinc-500">{option.description}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : null}

          {step === 1 ? (
            <div className="grid gap-5">
              <Field label="Card label">
                <Input value={cardLabel} onChange={(event) => setCardLabel(event.target.value)} />
              </Field>

              <div>
                <p className="text-sm font-semibold text-zinc-950">Color presets</p>
                <div className="mt-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
                  {colorPresets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => applyPreset(preset)}
                      className="rounded-md border border-zinc-200 bg-white p-3 text-left transition-colors hover:border-zinc-400"
                    >
                      <span className="flex h-8 overflow-hidden rounded-md border border-white shadow-sm">
                        <span className="flex-1" style={{ backgroundColor: preset.primary }} />
                        <span className="flex-1" style={{ backgroundColor: preset.secondary }} />
                        <span className="flex-1" style={{ backgroundColor: preset.accent }} />
                      </span>
                      <span className="mt-2 block text-sm font-semibold text-zinc-950">{preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 md:grid-cols-3">
                <ColorField label="Primary" value={primary} onChange={setPrimary} />
                <ColorField label="Secondary" value={secondary} onChange={setSecondary} />
                <ColorField label="Accent" value={accent} onChange={setAccent} />
              </div>
            </div>
          ) : null}

          {step === 2 ? (
            <div className="grid gap-5">
                <section className="rounded-md border border-zinc-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-zinc-950">Modules</h3>
                      <p className="mt-1 text-sm leading-6 text-zinc-500">
                        Operational capabilities enabled for the distributor admin workspace.
                      </p>
                    </div>
                    <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700">
                      {enabledModules.size}/{entitledModuleCount} on
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3">
                    {moduleCatalog.map((module) => {
                      const isEnabled = enabledModules.has(module.key);
                      const isLocked = !module.entitled;

                      return (
                        <button
                          key={module.key}
                          type="button"
                          disabled={isLocked}
                          onClick={() => toggleFeature(module.key)}
                          className={cn(
                            "flex w-full items-start justify-between gap-4 rounded-md border bg-white p-3 text-left transition-colors",
                            isEnabled ? "border-zinc-950 shadow-sm" : "border-zinc-200 hover:border-zinc-400",
                            isLocked && "cursor-not-allowed bg-zinc-50 opacity-70 hover:border-zinc-200",
                          )}
                        >
                          <span className="min-w-0">
                            <span className="block text-sm font-semibold text-zinc-950">{module.label}</span>
                            <span className="mt-1 block text-sm leading-5 text-zinc-500">{module.description}</span>
                          </span>
                          {isEnabled ? (
                            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-md border border-emerald-200 bg-emerald-50 text-emerald-700">
                              <Check className="size-4" />
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="rounded-md border border-zinc-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-zinc-950">App Marketplace</h3>
                      <p className="mt-1 text-sm leading-6 text-zinc-500">
                        Choose the apps that appear in the distributor cardholder experience.
                      </p>
                    </div>
                    <span className="rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-700">
                      {selectedMarketplaceApps.length} apps
                    </span>
                  </div>
                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {marketplaceApps.map((app) => (
                      <MarketplaceAppButton
                        app={app}
                        key={app.key}
                        locked={app.key === "home"}
                        selected={selectedApps.has(app.key)}
                        onToggle={() => toggleApp(app.key)}
                      />
                    ))}
                  </div>
                </section>
            </div>
          ) : null}

          {step === 3 ? (
            <div className="grid gap-5">
              <div className="grid gap-3 sm:grid-cols-3">
                {benefitModules.map((benefit) => {
                  const isEnabled =
                    benefit.key === "cashback"
                      ? cashbackEnabled
                      : benefit.key === "loyalty"
                        ? loyaltyEnabled
                        : pointsEnabled;
                  const Icon = benefit.icon;

                  return (
                    <button
                      key={benefit.key}
                      type="button"
                      onClick={() => {
                        if (benefit.key === "cashback") setCashbackEnabled((value) => !value);
                        if (benefit.key === "loyalty") setLoyaltyEnabled((value) => !value);
                        if (benefit.key === "points") setPointsEnabled((value) => !value);
                      }}
                      className={cn(
                        "rounded-md border bg-white p-3 text-left transition-colors",
                        isEnabled ? "border-zinc-950 shadow-sm" : "border-zinc-200 hover:border-zinc-400",
                      )}
                    >
                      <span className="flex items-start justify-between gap-3">
                        <span className={cn("grid size-9 place-items-center rounded-md", isEnabled ? "bg-zinc-950 text-white" : "bg-zinc-100 text-zinc-500")}>
                          <Icon className="size-4" />
                        </span>
                        <span className={cn("rounded-md px-2 py-1 text-xs font-medium", isEnabled ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-500")}>
                          {isEnabled ? "On" : "Off"}
                        </span>
                      </span>
                      <p className="mt-3 text-sm font-semibold text-zinc-950">{benefit.title}</p>
                      <p className="mt-1 text-sm leading-5 text-zinc-500">{benefit.description}</p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-zinc-950">Launch benefits</p>
                    <p className="mt-1 text-sm text-zinc-500">{activeBenefitCount} benefit families enabled for the first card package.</p>
                  </div>
                  <span className="rounded-md bg-white px-3 py-1 text-sm font-semibold text-zinc-900 shadow-sm">
                    {activeBenefitCount}/3 on
                  </span>
                </div>
                <div className="mt-4 grid gap-4">
                  <SliderField
                    disabled={!cashbackEnabled}
                    label="Cashback rate"
                    max={12}
                    min={1}
                    suffix="%"
                    value={cashbackRate}
                    onChange={setCashbackRate}
                  />
                  <SliderField
                    disabled={!loyaltyEnabled}
                    label="Visits to unlock loyalty reward"
                    max={10}
                    min={1}
                    suffix=" visits"
                    value={loyaltyVisits}
                    onChange={setLoyaltyVisits}
                  />
                  <SliderField
                    disabled={!pointsEnabled}
                    label="Promotional points multiplier"
                    max={5}
                    min={1}
                    suffix="x"
                    value={pointsMultiplier}
                    onChange={setPointsMultiplier}
                  />
                  <SliderField
                    label="Eligible merchant slots"
                    max={12}
                    min={1}
                    suffix=" merchants"
                    value={merchantSlots}
                    onChange={setMerchantSlots}
                  />
                </div>
              </div>

              <div className="grid gap-3">
                <BenefitSummary
                  icon={BadgePercent}
                  title="Cashback campaign"
                  value={cashbackEnabled ? `${cashbackRate}%` : "Off"}
                  detail={`Reward card spend at selected merchants. ${merchantSlots} merchant slots reserved.`}
                  muted={!cashbackEnabled}
                />
                <BenefitSummary
                  icon={Trophy}
                  title="Loyalty campaign"
                  value={loyaltyEnabled ? `${loyaltyVisits} visits` : "Off"}
                  detail="Unlock a repeat-visit perk for active cardholders."
                  muted={!loyaltyEnabled}
                />
                <BenefitSummary
                  icon={Sparkles}
                  title="Points campaign"
                  value={pointsEnabled ? `${pointsMultiplier}x` : "Off"}
                  detail="Add promotional points moments for launch windows and merchant categories."
                  muted={!pointsEnabled}
                />
              </div>
            </div>
          ) : null}

          {step === 4 ? (
            <div className="grid gap-5">
              <div className="grid gap-3 md:grid-cols-2">
                <ReviewItem label="Distributor" value={name} />
                <ReviewItem label="Public path" value={`/${slug}`} />
                <ReviewItem label="Owner" value={ownerEmail} />
                <ReviewItem label="Type" value={selectedType.label} />
                <ReviewItem label="Card" value={cardLabel} />
                <ReviewItem label="Modules" value={`${enabledModules.size} enabled`} />
                <ReviewItem label="Apps" value={`${selectedMarketplaceApps.length} selected`} />
                <ReviewItem label="Benefits" value={`${activeBenefitCount} enabled · ${cashbackRate}% cashback · ${merchantSlots} merchants`} />
              </div>

              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-4">
                <p className="text-sm font-semibold text-zinc-950">Provisioning checklist</p>
                <div className="mt-3 grid gap-2">
                  {[
                    "Create distributor workspace",
                    "Generate owner invitation",
                    "Seed card, terms, and feature entitlements",
                    "Prepare promote flow for handoff",
                  ].map((item) => (
                    <div key={item} className="flex items-center gap-2 text-sm text-zinc-700">
                      <CheckCircle2 className="size-4 text-emerald-600" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <Button size="lg" className="w-full justify-center sm:w-fit" onClick={provisionDistributor}>
                <Check className="size-4" />
                Provision distributor
              </Button>
            </div>
          ) : null}
          </div>
        </main>

        <aside className="border-t border-[var(--app-border)] bg-white p-4 sm:p-6 lg:border-l lg:border-t-0">
          <div className="sticky top-28">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-800">
                {previewMode === "card" ? <Palette className="size-4" /> : <Grid3X3 className="size-4" />}
                Live setup preview
              </div>
              <span className="rounded-md bg-white px-2 py-1 text-xs font-medium text-zinc-500 shadow-sm">Draft</span>
            </div>

            <div className="mb-4 grid grid-cols-2 rounded-md border border-zinc-200 bg-zinc-50 p-1">
              <button
                className={cn("h-8 rounded-md text-sm font-semibold transition-colors", previewMode === "card" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-950")}
                type="button"
                onClick={() => setPreviewMode("card")}
              >
                Card
              </button>
              <button
                className={cn("h-8 rounded-md text-sm font-semibold transition-colors", previewMode === "app" ? "bg-white text-zinc-950 shadow-sm" : "text-zinc-500 hover:text-zinc-950")}
                type="button"
                onClick={() => setPreviewMode("app")}
              >
                App
              </button>
            </div>

            {previewMode === "app" ? (
              <WizardPhonePreview
                apps={selectedMarketplaceApps}
                card={previewCard}
                distributorName={name}
                primary={primary}
                secondary={secondary}
              />
            ) : (
              <>
                <CardPreview card={previewCard} />

                <div className="mt-4 space-y-3 rounded-md bg-white p-4 shadow-sm">
                  <div>
                    <p className="font-semibold text-zinc-950">{name || "Distributor name"}</p>
                    <p className="mt-1 text-sm text-zinc-500">/{slug || "slug"} · {selectedType.label}</p>
                  </div>
                  <div className="grid gap-2 border-t border-zinc-100 pt-3 text-sm">
                    <PreviewRow label="Owner" value={ownerEmail} />
                    <PreviewRow label="Card" value={cardLabel} />
                    <PreviewRow label="Modules" value={`${enabledModules.size} enabled`} />
                    <PreviewRow label="Apps" value={`${selectedMarketplaceApps.length} selected`} />
                  </div>
                </div>

                <div className="mt-3 rounded-md border border-zinc-200 bg-white p-3">
                  <p className="text-xs font-semibold uppercase text-zinc-500">Terms snapshot</p>
                  <p className="mt-2 text-sm leading-6 text-zinc-700">{redemption}</p>
                </div>
              </>
            )}

            {previewMode === "app" ? (
              <div className="mt-4 rounded-md border border-zinc-200 bg-white p-3 text-sm">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-500">Selected apps</span>
                  <span className="font-semibold text-zinc-950">{selectedMarketplaceApps.length}</span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {selectedMarketplaceApps.slice(0, 6).map((app) => (
                    <span className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-xs font-medium text-zinc-700" key={app.key}>
                      {app.label}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </aside>
      </div>

      <div className="sticky bottom-0 z-20 flex items-center justify-between gap-3 border-t border-[var(--app-border)] bg-white px-4 py-4 shadow-[0_-8px_24px_rgb(24_24_27/0.04)] sm:px-6">
        <Button variant="outline" disabled={step === 0} onClick={() => goToStep(step - 1)}>
          <ArrowLeft className="size-4" />
          Back
        </Button>
        {step < steps.length - 1 ? (
          <Button onClick={() => goToStep(step + 1)}>
            Next
            <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button onClick={provisionDistributor}>
            Provision
            <Check className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

function DistributorProvisionSuccess({
  appCount,
  cardLabel,
  distributorName,
  moduleCount,
  ownerEmail,
  slug,
  typeLabel,
}: {
  appCount: number;
  cardLabel: string;
  distributorName: string;
  moduleCount: number;
  ownerEmail: string;
  slug: string;
  typeLabel: string;
}) {
  const adminHref = routes.distributorAdmin(slug);
  const websiteHref = routes.distributorLanding(slug);

  return (
    <div className="min-h-screen bg-white">
      <div className="border-b border-[var(--app-border)] bg-white px-4 py-4 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-zinc-500">Distributor provisioned</p>
            <h1 className="mt-1 text-2xl font-semibold text-zinc-950">{distributorName}</h1>
          </div>
          <Button asChild variant="outline">
            <Link href={routes.distributors}>
              <ArrowLeft className="size-4" />
              Back to distributors
            </Link>
          </Button>
        </div>
      </div>

      <main className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-8 sm:px-6 lg:py-10">
        <section className="rounded-lg border border-zinc-200 bg-white p-6 shadow-sm shadow-zinc-200/70">
          <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
            <div className="max-w-2xl">
              <span className="grid size-12 place-items-center rounded-md bg-emerald-50 text-emerald-700">
                <CheckCircle2 className="size-6" />
              </span>
              <h2 className="mt-5 text-2xl font-semibold text-zinc-950">Setup shell is ready</h2>
              <p className="mt-2 text-sm leading-6 text-zinc-600">
                The distributor workspace, starter card, app modules, and owner handoff are prepared. Continue into the distributor
                admin to finish operational details, publish the public site, or open the launch handoff workflow.
              </p>
            </div>
            <div className="rounded-md border border-zinc-200 bg-white p-4 text-sm shadow-sm">
              <p className="font-semibold text-zinc-950">/{slug}</p>
              <p className="mt-1 text-zinc-500">{typeLabel} · {cardLabel}</p>
              <p className="mt-3 text-zinc-500">Owner invite</p>
              <p className="font-medium text-zinc-950">{ownerEmail}</p>
            </div>
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <SuccessLinkCard
            description="Open the distributor operator workspace to continue setup from their side."
            href={adminHref}
            icon={Building2}
            title="Open distributor admin"
          />
          <SuccessLinkCard
            description="Review the public distributor website experience before sharing it."
            href={websiteHref}
            icon={Globe2}
            title="View website"
            external
          />
          <SuccessLinkCard
            description="Start the launch checklist, invite handoff, and promotion tasks."
            href={routes.distributorPromote(slug)}
            icon={Send}
            title="Continue launch setup"
          />
        </section>

        <section className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70">
          <div className="flex flex-col gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="font-semibold text-zinc-950">Keep editing</h2>
              <p className="mt-1 text-sm text-zinc-500">Jump into the specific setup area that needs refinement next.</p>
            </div>
            <span className="rounded-md border border-zinc-200 bg-white px-3 py-1 text-sm font-medium text-zinc-600">
              {moduleCount} modules · {appCount} apps
            </span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <InlineSetupLink href={routes.distributorCard(slug)} icon={CreditCard} label="Card design" />
            <InlineSetupLink href={routes.distributorLandingEditor(slug)} icon={Palette} label="Website editor" />
            <InlineSetupLink href={routes.distributorFeatures(slug)} icon={Grid3X3} label="App marketplace" />
            <InlineSetupLink href={routes.distributorTeam(slug)} icon={Mail} label="Invite team" />
          </div>
        </section>
      </main>
    </div>
  );
}

function saveCreatedDistributor(record: CreatedDistributorRecord) {
  const existingRecords = readCreatedDistributors();
  const nextRecords = [
    record,
    ...existingRecords.filter((item) => item.distributor.slug !== record.distributor.slug),
  ];

  window.localStorage.setItem(createdDistributorsStorageKey, JSON.stringify(nextRecords));
  window.localStorage.setItem(
    prototypeDistributorStateStorageKey(record.distributor.slug),
    JSON.stringify(record.state),
  );
  window.dispatchEvent(new Event(createdDistributorsStorageKey));
  window.dispatchEvent(new Event(prototypeDistributorStateStorageKey(record.distributor.slug)));
}

function readCreatedDistributors(): CreatedDistributorRecord[] {
  try {
    const snapshot = window.localStorage.getItem(createdDistributorsStorageKey);
    return snapshot ? JSON.parse(snapshot) as CreatedDistributorRecord[] : [];
  } catch {
    return [];
  }
}

function SuccessLinkCard({
  description,
  external = false,
  href,
  icon: Icon,
  title,
}: {
  description: string;
  external?: boolean;
  href: string;
  icon: LucideIcon;
  title: string;
}) {
  return (
    <Link className="group rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70 transition hover:border-zinc-400" href={href}>
      <div className="flex items-start justify-between gap-4">
        <span className="grid size-10 place-items-center rounded-md bg-zinc-950 text-white">
          <Icon className="size-5" />
        </span>
        {external ? <ExternalLink className="size-4 text-zinc-400 group-hover:text-zinc-950" /> : <ArrowRight className="size-4 text-zinc-400 group-hover:text-zinc-950" />}
      </div>
      <h3 className="mt-4 font-semibold text-zinc-950">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-zinc-500">{description}</p>
    </Link>
  );
}

function InlineSetupLink({ href, icon: Icon, label }: { href: string; icon: LucideIcon; label: string }) {
  return (
    <Link className="inline-flex h-10 items-center justify-between gap-3 rounded-md border border-zinc-200 bg-white px-3 text-sm font-medium text-zinc-950 hover:border-zinc-400" href={href}>
      <span className="inline-flex items-center gap-2">
        <Icon className="size-4 text-zinc-500" />
        {label}
      </span>
      <ChevronRight className="size-4 text-zinc-400" />
    </Link>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-2 text-sm font-medium text-zinc-950">
      {label}
      {children}
    </label>
  );
}

function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-2 text-sm font-medium text-zinc-950">
      {label}
      <span className="flex gap-2">
        <input className="h-9 w-12 shrink-0 rounded-md border border-zinc-300 bg-white p-1" type="color" value={value} onChange={(event) => onChange(event.target.value)} />
        <Input value={value} onChange={(event) => onChange(event.target.value)} />
      </span>
    </label>
  );
}

function SliderField({
  disabled = false,
  label,
  max,
  min,
  onChange,
  suffix,
  value,
}: {
  disabled?: boolean;
  label: string;
  max: number;
  min: number;
  onChange: (value: number) => void;
  suffix: string;
  value: number;
}) {
  return (
    <label className={cn("grid gap-2 text-sm font-medium", disabled ? "text-zinc-400" : "text-zinc-950")}>
      <span className="flex items-center justify-between gap-3">
        <span>{label}</span>
        <span className={cn("rounded-md px-2 py-1 text-xs font-semibold", disabled ? "bg-zinc-100 text-zinc-400" : "bg-white text-zinc-900 shadow-sm")}>
          {value}{suffix}
        </span>
      </span>
      <input
        className="h-2 w-full cursor-pointer accent-zinc-950 disabled:cursor-not-allowed disabled:opacity-40"
        disabled={disabled}
        max={max}
        min={min}
        type="range"
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function BenefitSummary({
  detail,
  icon: Icon,
  muted = false,
  title,
  value,
}: {
  detail: string;
  icon: LucideIcon;
  muted?: boolean;
  title: string;
  value: string;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-4 rounded-md border p-3", muted ? "border-zinc-200 bg-zinc-50 opacity-70" : "border-zinc-200 bg-white")}>
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-md", muted ? "bg-zinc-100 text-zinc-500" : "bg-teal-50 text-teal-700")}>
          <Icon className="size-4" />
        </span>
        <span>
          <span className="block text-sm font-semibold text-zinc-950">{title}</span>
          <span className="mt-1 block text-sm leading-5 text-zinc-500">{detail}</span>
        </span>
      </div>
      <span className="shrink-0 rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-900">{value}</span>
    </div>
  );
}

function MarketplaceAppButton({
  app,
  locked = false,
  onToggle,
  selected,
}: {
  app: (typeof marketplaceApps)[number];
  locked?: boolean;
  onToggle: () => void;
  selected: boolean;
}) {
  const Icon = app.icon;

  return (
    <button
      className={cn(
        "rounded-md border bg-white p-4 text-left transition-colors disabled:cursor-not-allowed",
        selected ? "border-zinc-950 shadow-sm" : "border-zinc-200 hover:border-zinc-400",
        locked && "bg-zinc-50",
      )}
      disabled={locked}
      onClick={onToggle}
      type="button"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-md text-white" style={{ backgroundColor: app.color }}>
          <Icon className="size-5" />
        </span>
        {locked ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-xs font-semibold text-zinc-500">
            <Lock className="size-3" />
            Core
          </span>
        ) : (
          <span className={cn("rounded-md px-2 py-1 text-xs font-semibold", selected ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600")}>
            {selected ? "Added" : "Add"}
          </span>
        )}
      </div>
      <p className="mt-3 font-semibold text-zinc-950">{app.label}</p>
      <p className="mt-1 line-clamp-2 text-sm leading-5 text-zinc-500">{app.description}</p>
      <p className="mt-3 text-xs font-semibold uppercase text-zinc-400">{app.category}</p>
    </button>
  );
}

function WizardPhonePreview({
  apps,
  card,
  distributorName,
  primary,
  secondary,
}: {
  apps: typeof marketplaceApps;
  card: CardProduct;
  distributorName: string;
  primary: string;
  secondary: string;
}) {
  return (
    <div className="mx-auto w-full max-w-[340px] rounded-[34px] bg-black p-2 shadow-[0_22px_56px_rgba(0,0,0,0.22)]">
      <div className="relative min-h-[680px] overflow-hidden rounded-[27px] bg-white">
        <div className="absolute left-1/2 top-4 z-20 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
        <div
          className="px-5 pb-5 pt-6 text-white"
          style={{
            background: `linear-gradient(160deg, ${primary} 0%, ${secondary} 64%, ${primary} 100%)`,
          }}
        >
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
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-black text-sm font-bold text-white">
                {(distributorName || "D").slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white/85">Your {distributorName || "Distributor"} Rewards</p>
                <p className="mt-0.5 text-2xl font-bold leading-none">$0.00</p>
              </div>
            </div>
            <MoreHorizontal className="mt-2 size-5 shrink-0 text-white/80" />
          </div>

          <div
            className="relative z-10 mt-4 aspect-[1.58/1] rounded-2xl p-4 shadow-xl"
            style={{
              background: `linear-gradient(135deg, ${card.design.gradientFrom}, ${card.design.gradientTo})`,
              color: card.design.textColor,
            }}
          >
            <div className="flex h-full flex-col justify-between">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-[0.18em] opacity-75">mCards</p>
                  <p className="mt-2 text-lg font-semibold">{card.design.label}</p>
                </div>
                <div className="grid size-9 place-items-center rounded-md bg-white/20 text-xs font-semibold">ID</div>
              </div>
              <div>
                <p className="font-mono text-base font-semibold tracking-normal">{card.design.numberPreview}</p>
                <p className="mt-2 truncate text-xs opacity-75">{card.name}</p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 px-4">
            <DeviceAction icon={Send} label="Send an mCard" />
            <DeviceAction icon={Banknote} label="Manage Money" />
          </div>
        </div>

        <div className="-mt-1 rounded-t-[24px] bg-white px-5 pb-24 pt-4 shadow-[0_-10px_24px_rgba(0,0,0,0.08)]">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-lg font-bold">Apps</h3>
            <span className="text-sm font-semibold text-[#4f46e5]">Add</span>
          </div>

          <div className="grid grid-cols-4 gap-x-3 gap-y-5">
            {apps.slice(0, 8).map((app, index) => (
              <DeviceAppTile app={app} active={index === 0} key={app.key} />
            ))}
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 grid grid-cols-5 border-t border-black/10 bg-white px-3 pb-3 pt-2">
          {[
            { label: "Apps", icon: Grid3X3, active: true },
            { label: "Card", icon: WalletCards },
            { label: "", icon: Home, center: true },
            { label: "History", icon: History },
            { label: "Profile", icon: User },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={cn("flex flex-col items-center justify-end gap-1 text-[10px]", item.active ? "text-black" : "text-black/40", item.center && "-mt-7")}
                key={item.label || "home"}
                type="button"
              >
                <span className={item.center ? "grid size-14 place-items-center rounded-full bg-black text-white shadow-lg ring-4 ring-white" : "grid size-6 place-items-center"}>
                  <Icon className={item.center ? "size-6" : "size-5"} />
                </span>
                {item.label ? <span>{item.label}</span> : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function DeviceAction({ icon: Icon, label }: { icon: LucideIcon; label: string }) {
  return (
    <button className="flex flex-col items-center gap-2 text-center text-xs font-semibold" type="button">
      <span className="grid size-11 place-items-center rounded-full bg-white/18 text-white backdrop-blur">
        <Icon className="size-5" />
      </span>
      {label}
    </button>
  );
}

function DeviceAppTile({ active, app }: { active: boolean; app: (typeof marketplaceApps)[number] }) {
  const Icon = app.icon;

  return (
    <button className="min-w-0 text-center" type="button">
      <span
        className={cn("mx-auto grid size-12 place-items-center rounded-2xl text-white shadow-sm", active && "ring-2 ring-[#f053ff] ring-offset-2")}
        style={{ backgroundColor: app.color }}
      >
        <Icon className="size-5" />
      </span>
      <span className="mt-2 block truncate text-[11px] font-medium text-black/80">{app.label}</span>
    </button>
  );
}

function ReviewItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-zinc-200 bg-white p-4">
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-1 break-words font-semibold text-zinc-950">{value}</p>
    </div>
  );
}

function PreviewRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-zinc-500">{label}</span>
      <span className="truncate font-medium text-zinc-900">{value}</span>
    </div>
  );
}
