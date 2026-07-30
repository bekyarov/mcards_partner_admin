"use client";

import {
  Banknote,
  Battery,
  Bell,
  CircleDollarSign,
  Gift,
  Grid3X3,
  History,
  Home,
  Lock,
  MoreHorizontal,
  Send,
  Signal,
  Store,
  Tag,
  User,
  WalletCards,
  Wifi,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { can } from "@/lib/network-builder/permissions";
import {
  cardSurfaceStyle,
  isLightCardSurface,
} from "@/lib/network-builder/card-backgrounds";
import type { CardProduct, Distributor, FeatureEntitlement } from "@/lib/network-builder/types";
import { usePrototypeRole } from "@/components/prototype/use-prototype-role";
import type { PrototypeDistributorState } from "./use-prototype-distributor-state";
import { usePrototypeDistributorState } from "./use-prototype-distributor-state";

type MarketplaceApp = {
  key: string;
  label: string;
  description: string;
  category: string;
  color: string;
  icon: LucideIcon;
};

const marketplaceApps: MarketplaceApp[] = [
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
    icon: Gift,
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
    key: "campaigns",
    label: "Boosts",
    description: "Timed campaigns and targeted supporter activation.",
    category: "Growth",
    color: "#db2777",
    icon: Send,
  },
];

export function MarketplacePhonePreview({
  appConfig,
  card,
  distributor,
}: {
  appConfig: PrototypeDistributorState["appConfig"];
  card: CardProduct;
  distributor: Distributor;
}) {
  const previewApps = marketplaceApps.filter((app) => ["home", "wallet", "qr-checkout"].includes(app.key));

  return <MemberAppDevice appConfig={appConfig} apps={previewApps} card={card} distributor={distributor} />;
}

export function FeaturesEditor({
  distributor,
  slug,
  initialState,
}: {
  distributor: Distributor;
  slug: string;
  initialState: PrototypeDistributorState;
}) {
  const { state, actions } = usePrototypeDistributorState(slug, initialState);
  const role = usePrototypeRole("network_admin");
  const canEdit = can(role, "feature:update");
  const selectedApps = marketplaceApps.filter((app) => isAppSelected(app.key, state.features));
  const catalogApps = marketplaceApps.filter((app) => app.key !== "home");

  const toggleApp = (app: MarketplaceApp) => {
    if (!canEdit || app.key === "home") return;

    const existing = state.features.find((feature) => feature.key === app.key);
    if (existing && !existing.entitled) return;

    if (existing) {
      actions.setFeatures(
        state.features.map((feature) =>
          feature.key === app.key ? { ...feature, enabled: !feature.enabled } : feature,
        ),
      );
      return;
    }

    actions.setFeatures([
      ...state.features,
      {
        key: app.key,
        label: app.label,
        description: app.description,
        category: app.category,
        entitled: true,
        enabled: true,
      },
    ]);
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[400px_minmax(0,1fr)]">
      <section className="xl:sticky xl:top-6 xl:self-start">
        <MemberAppDevice
          distributor={distributor}
          appConfig={state.appConfig}
          card={state.card}
          apps={selectedApps}
        />
      </section>

      <section className="space-y-6">
        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70">
          <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
            <div>
              <h2 className="text-xl font-semibold">Selected apps</h2>
              <p className="mt-1 text-sm leading-6 text-zinc-600">
                These apps are currently visible in the supporter app preview.
              </p>
            </div>
            <Button variant="outline" onClick={actions.reset}>
              Reset
            </Button>
          </div>
          {!canEdit ? (
            <div className="mt-4 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              Current prototype role can inspect the marketplace but cannot change app selections.
            </div>
          ) : null}
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {selectedApps.map((app) => (
              <MarketplaceAppCard
                app={app}
                key={app.key}
                locked={app.key === "home"}
                selected
                onToggle={() => toggleApp(app)}
              />
            ))}
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5 shadow-sm shadow-zinc-200/70">
          <div>
            <h2 className="text-xl font-semibold">All apps</h2>
            <p className="mt-1 text-sm leading-6 text-zinc-600">
              Add apps to the network and they will appear in the phone preview.
            </p>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {catalogApps.map((app) => {
              const feature = state.features.find((item) => item.key === app.key);
              const selected = isAppSelected(app.key, state.features);
              return (
                <MarketplaceAppCard
                  app={app}
                  disabled={!canEdit || feature?.entitled === false}
                  key={app.key}
                  locked={feature?.entitled === false}
                  selected={selected}
                  onToggle={() => toggleApp(app)}
                />
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

function isAppSelected(key: string, features: FeatureEntitlement[]) {
  if (key === "home") return true;
  return features.some((feature) => feature.key === key && feature.enabled);
}

function MarketplaceAppCard({
  app,
  disabled = false,
  locked = false,
  onToggle,
  selected,
}: {
  app: MarketplaceApp;
  disabled?: boolean;
  locked?: boolean;
  onToggle: () => void;
  selected: boolean;
}) {
  const Icon = app.icon;

  return (
    <button
      className="rounded-lg border border-zinc-200 bg-white p-4 text-left transition hover:border-zinc-300 hover:shadow-sm disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-400"
      disabled={disabled || locked}
      onClick={onToggle}
      type="button"
    >
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-12 shrink-0 place-items-center rounded-2xl text-white" style={{ backgroundColor: app.color }}>
          <Icon className="size-5" />
        </span>
        {locked ? (
          <Lock className="size-4 text-zinc-400" />
        ) : (
          <span className={`rounded-full px-2 py-1 text-xs font-semibold ${selected ? "bg-emerald-50 text-emerald-700" : "bg-zinc-100 text-zinc-600"}`}>
            {selected ? "Added" : "Add"}
          </span>
        )}
      </div>
      <p className="mt-4 font-semibold">{app.label}</p>
      <p className="mt-1 line-clamp-2 text-sm leading-6 text-zinc-500">{app.description}</p>
      <p className="mt-3 text-xs font-semibold uppercase tracking-[0.12em] text-zinc-400">{app.category}</p>
    </button>
  );
}

function MemberAppDevice({
  appConfig,
  apps,
  card,
  distributor,
}: {
  appConfig: PrototypeDistributorState["appConfig"];
  apps: MarketplaceApp[];
  card: CardProduct;
  distributor: Distributor;
}) {
  const theme = appConfig.theme;
  const cardNumberParts = card.design.numberPreview.trim().split(/\s+/);
  const lastFour = cardNumberParts.at(-1) ?? "1234";
  const isLightCard = isLightCardSurface(card.design);

  return (
    <div className="mx-auto w-full max-w-[370px] rounded-[40px] bg-black p-2.5 shadow-[0_26px_70px_rgba(0,0,0,0.28)]">
      <div className="relative min-h-[760px] overflow-hidden rounded-[31px] bg-white">
        <div className="absolute left-1/2 top-5 z-20 h-6 w-24 -translate-x-1/2 rounded-full bg-black" />
        <div
          className="px-5 pb-5 pt-7 text-white"
          style={{
            background: `linear-gradient(160deg, ${theme.primary} 0%, ${theme.secondary} 60%, ${theme.primary} 100%)`,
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
                {distributor.name.slice(0, 1)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-white/85">Your {distributor.name} Rewards</p>
                <p className="mt-0.5 text-2xl font-bold leading-none">$0.00</p>
              </div>
            </div>
            <MoreHorizontal className="mt-2 size-5 shrink-0 text-white/80" />
          </div>

          <div
            className="relative z-10 mt-4 aspect-[1.58/1] rounded-2xl p-4 shadow-xl"
            style={{
              ...cardSurfaceStyle(card.design),
              color: isLightCard ? "#18181b" : card.design.textColor,
            }}
          >
            <div className="flex items-start justify-between">
              <span
                className={`relative grid size-9 place-items-center rounded-lg text-xs font-bold ${
                  isLightCard ? "bg-black/8" : "bg-black/15"
                }`}
              >
                {card.design.logoMark ?? card.design.label.slice(0, 1)}
              </span>
              <WalletCards className="relative size-6 opacity-80" />
            </div>
            <div className="relative mt-9 flex items-end justify-between gap-3">
              <p className="min-w-0 truncate text-lg font-semibold tracking-[0.28em]">{card.design.numberPreview.replace(lastFour, "").trim() || "•••• •••• ••••"}</p>
              <div className="text-right">
                <p className="text-[11px] opacity-70">{card.design.label}</p>
                <p className="mt-1 text-2xl font-bold">{lastFour}</p>
              </div>
            </div>
            <div className="relative mt-5 flex justify-end -space-x-2">
              <span className="size-8 rounded-full bg-[#ff5f45]" />
              <span className="size-8 rounded-full bg-[#ffb24a]" />
            </div>
          </div>

          <div className="mt-3 flex justify-center gap-1.5">
            <span className="h-1.5 w-5 rounded-full bg-white" />
            <span className="size-1.5 rounded-full bg-white/45" />
            <span className="size-1.5 rounded-full bg-white/45" />
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 px-5">
            <DeviceAction icon={Send} label="Send an mCard" />
            <DeviceAction icon={Banknote} label="Manage Money" />
          </div>
        </div>

        <div className="-mt-1 rounded-t-[24px] bg-white px-5 pb-24 pt-3 shadow-[0_-10px_24px_rgba(0,0,0,0.08)]">
          <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-xl font-bold">Apps</h3>
            <span className="text-sm font-semibold text-[#4f46e5]">Add</span>
          </div>

          <div className="grid grid-cols-4 gap-x-4 gap-y-5">
            {apps.slice(0, 8).map((app, index) => (
              <DeviceAppTile app={app} active={index === 0} key={app.key} />
            ))}
          </div>
        </div>

        <div className="absolute inset-x-0 bottom-0 grid grid-cols-5 border-t border-black/10 bg-white px-3 pb-3 pt-2">
          {[
            { label: "Apps", icon: Grid3X3, active: true },
            { label: "Accounts", icon: WalletCards },
            { label: "", icon: Home, center: true },
            { label: "History", icon: History },
            { label: "Profile", icon: User },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                className={`flex flex-col items-center justify-end gap-1 text-[10px] ${item.active ? "text-black" : "text-black/42"} ${item.center ? "-mt-7" : ""}`}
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
      <span className="grid size-12 place-items-center rounded-full bg-white/18 text-white backdrop-blur">
        <Icon className="size-5" />
      </span>
      {label}
    </button>
  );
}

function DeviceAppTile({ active, app }: { active: boolean; app: MarketplaceApp }) {
  const Icon = app.icon;

  return (
    <button className="min-w-0 text-center" type="button">
      <span
        className={`mx-auto grid size-14 place-items-center rounded-2xl text-white shadow-sm ${active ? "ring-2 ring-[#f053ff] ring-offset-2" : ""}`}
        style={{ backgroundColor: app.color }}
      >
        <Icon className="size-6" />
      </span>
      <span className="mt-2 block truncate text-[11px] font-medium text-black/80">{app.label}</span>
    </button>
  );
}
