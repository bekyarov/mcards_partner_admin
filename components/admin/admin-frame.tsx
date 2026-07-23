"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Building2,
  ChevronDown,
  Church,
  Clock3,
  CreditCard,
  DollarSign,
  Gift,
  GraduationCap,
  History,
  Hotel,
  Home,
  LayoutDashboard,
  Megaphone,
  MessageSquare,
  HeartHandshake,
  Network,
  Settings,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Star,
  Store,
  Trophy,
  UsersRound,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DebugScenarioPanel } from "@/components/prototype/debug-scenario-panel";
import { MCardsLogo } from "@/components/shared/mcards-logo";
import { distributors, network } from "@/lib/network-builder/fixtures";
import { routes } from "@/lib/network-builder/routes";
import type { DistributorType, Role } from "@/lib/network-builder/types";
import { cn } from "@/lib/utils";
import { AccountMenu } from "@/components/auth/account-menu";

export type AdminIcon =
  | "activity"
  | "analytics"
  | "building"
  | "card"
  | "campaigns"
  | "dashboard"
  | "features"
  | "history"
  | "home"
  | "landing"
  | "messages"
  | "moderation"
  | "paygraph"
  | "perks"
  | "promote"
  | "settings"
  | "team"
  | "transactions"
  | "app";

export type AdminNavItem = {
  label: string;
  href: string;
  icon: AdminIcon;
  section?: string;
};

const icons: Record<AdminIcon, LucideIcon> = {
  activity: Activity,
  analytics: BarChart3,
  building: Building2,
  card: CreditCard,
  campaigns: DollarSign,
  dashboard: LayoutDashboard,
  features: SlidersHorizontal,
  history: History,
  home: Home,
  landing: Settings2,
  messages: MessageSquare,
  moderation: ShieldCheck,
  paygraph: Network,
  perks: Gift,
  promote: Megaphone,
  settings: Settings,
  team: UsersRound,
  transactions: Clock3,
  app: Smartphone,
};

const distributorTypeIcons: Record<DistributorType, LucideIcon> = {
  celebrity: Star,
  church: Church,
  hospitality: Hotel,
  membership: UsersRound,
  nonprofit: HeartHandshake,
  retail: Store,
  school: GraduationCap,
  sports_team: Trophy,
};

const partnerOrganizations = [
  {
    id: network.id,
    name: network.name,
    descriptor: "Partner network",
    logo: "mcards",
    color: network.brand.primary,
  },
  {
    id: "partner-signal-north",
    name: "Signal North Agency",
    descriptor: "Channel marketing agency",
    color: "#2563eb",
  },
  {
    id: "partner-launchlane",
    name: "LaunchLane Studio",
    descriptor: "Growth campaign partner",
    color: "#7c3aed",
  },
  {
    id: "partner-copperfield",
    name: "Copperfield Media",
    descriptor: "Performance marketing agency",
    color: "#b45309",
  },
] satisfies {
  id: string;
  name: string;
  descriptor: string;
  logo?: "mcards";
  color: string;
}[];

const partnerSelectionStorageKey = "mcards-selected-partner";

export function AdminFrame({
  children,
  navItems,
  role,
  scope,
  title,
  description,
  actions,
  hidePageHeader = false,
  sidebarContent,
  topContent,
  rightContent,
  rightContentWide = false,
  breadcrumbs,
  preferProvidedTitle = false,
}: {
  children: React.ReactNode;
  navItems: AdminNavItem[];
  role: Role;
  scope: string;
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  hidePageHeader?: boolean;
  sidebarContent?: React.ReactNode;
  topContent?: React.ReactNode;
  rightContent?: React.ReactNode;
  rightContentWide?: boolean;
  breadcrumbs?: React.ReactNode;
  preferProvidedTitle?: boolean;
}) {
  const pathname = usePathname();
  const groupedNavItems = navItems.reduce<{ section?: string; items: AdminNavItem[] }[]>((groups, item) => {
    const section = item.section;
    const group = groups.find((current) => current.section === section);
    if (group) {
      group.items.push(item);
      return groups;
    }

    return [...groups, { section, items: [item] }];
  }, []);
  const hasNavSections = navItems.some((item) => item.section);
  const isNetworkAdmin = role === "network_admin";
  const activeNavItem = navItems.find((item, index) => isNavItemActive(pathname, item.href, index));
  const pageTitle = preferProvidedTitle ? title : activeNavItem?.label ?? title;

  return (
    <div className="min-h-screen bg-[var(--app-bg)] text-[var(--app-text)]">
      <div
        className={cn(
          "grid",
          rightContent
            ? rightContentWide
              ? "lg:grid-cols-[260px_minmax(0,1fr)_640px]"
              : "lg:grid-cols-[260px_minmax(0,1fr)_380px]"
            : "lg:grid-cols-[260px_minmax(0,1fr)]",
        )}
      >
        <aside
          className={cn(
            "border-b border-[var(--app-border)] bg-[var(--app-sidebar-bg)] text-[var(--app-sidebar-text)] lg:sticky lg:row-span-2 lg:border-b-0 lg:border-r",
            "lg:top-0 lg:h-screen",
          )}
        >
          {sidebarContent ?? (
            <div className="flex h-full min-h-0 flex-col">
              {!isNetworkAdmin ? (
                <Link
                  href={routes.home}
                  className="hidden h-16 shrink-0 items-center border-b border-[var(--app-border)] px-5 lg:flex"
                  aria-label="mCards home"
                >
                  <MCardsLogo className="h-6 w-[124px]" />
                </Link>
              ) : null}
              <div className="flex gap-1 overflow-x-auto p-2 lg:min-h-0 lg:flex-1 lg:flex-col lg:overflow-y-auto lg:p-3">
                {isNetworkAdmin ? <DistributorSidebarIdentity scope={scope} /> : <PartnerSidebarIdentity />}
                {hasNavSections
                  ? groupedNavItems.map((group) => (
                      <div className="flex shrink-0 gap-1 lg:flex-col" key={group.section ?? "primary"}>
                        {group.section ? (
                          <p className="hidden px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)] lg:block">
                            {group.section}
                          </p>
                        ) : null}
                        {group.items.map((item) => (
                          <SidebarLink
                            key={item.href}
                            item={item}
                            active={isNavItemActive(pathname, item.href, navItems.indexOf(item))}
                          />
                        ))}
                      </div>
                    ))
                  : navItems.map((item, index) => (
                      <SidebarLink
                        key={item.href}
                        item={item}
                        active={isNavItemActive(pathname, item.href, index)}
                      />
                    ))}
              </div>
              <div className="mt-auto shrink-0">
                <AccountMenu portal={isNetworkAdmin ? "distributor" : "partner"} role={role} />
                {isNetworkAdmin ? <PoweredByMCards /> : null}
              </div>
            </div>
          )}
        </aside>

        {topContent ? (
          <div className="border-b border-[var(--app-border)] bg-[var(--app-card-bg)] lg:col-span-2 lg:col-start-2">
            {topContent}
          </div>
        ) : null}

        <main
          className={cn(
            "min-w-0 bg-[var(--app-bg)] lg:col-start-2",
            topContent ? "p-4 lg:p-6" : "px-4 py-6 lg:px-8",
          )}
        >
          <div className={cn("mx-auto w-full", isNetworkAdmin && "max-w-[1440px]")}>
            {!hidePageHeader ? (
              <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div className="min-w-0">
                  {breadcrumbs ? <div className="mb-2">{breadcrumbs}</div> : null}
                  <h1 className="text-3xl font-semibold tracking-normal text-[var(--app-text)]">{pageTitle}</h1>
                  {description ? <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--app-muted)]">{description}</p> : null}
                </div>
                {actions ? <div className="flex shrink-0 flex-wrap gap-2">{actions}</div> : null}
              </div>
            ) : null}
            {children}
          </div>
        </main>

        {rightContent ? (
          <aside className="hidden min-w-0 border-l border-[var(--app-border)] bg-[var(--app-card-bg)] lg:col-start-3 lg:block">
            {rightContent}
          </aside>
        ) : null}
      </div>
      <DebugScenarioPanel fallbackRole={role} />
    </div>
  );
}

function PartnerSidebarIdentity() {
  const [selectedPartnerId, setSelectedPartnerId] = useState(() => {
    if (typeof window === "undefined") return partnerOrganizations[0].id;

    const storedPartnerId = window.localStorage.getItem(partnerSelectionStorageKey);

    return storedPartnerId && partnerOrganizations.some((partner) => partner.id === storedPartnerId)
      ? storedPartnerId
      : partnerOrganizations[0].id;
  });
  const currentPartner = partnerOrganizations.find((partner) => partner.id === selectedPartnerId) ?? partnerOrganizations[0];

  const handlePartnerSelect = (partnerId: string) => {
    setSelectedPartnerId(partnerId);
    window.localStorage.setItem(partnerSelectionStorageKey, partnerId);
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="mb-3 hidden w-full items-center gap-3 rounded-md border border-[var(--app-border)] bg-[var(--app-card-bg)] px-2.5 py-2 text-left shadow-sm outline-none hover:bg-[var(--app-sidebar-hover)] lg:flex">
        <div
          className="grid size-9 shrink-0 place-items-center rounded-md border border-[var(--app-border)]"
          style={{ backgroundColor: currentPartner.color }}
        >
          {currentPartner.logo === "mcards" ? (
            <MCardsLogo className="h-4 w-7" color="#ffffff" />
          ) : (
            <span
              className="grid size-full place-items-center rounded-md text-white"
              style={{ backgroundColor: currentPartner.color }}
            >
              <Building2 className="size-4" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--app-sidebar-text)]">{currentPartner.name}</p>
          <p className="truncate text-xs text-[var(--app-muted)]">{currentPartner.descriptor}</p>
        </div>
        <ChevronDown className="size-4 shrink-0 text-[var(--app-muted)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {partnerOrganizations.map((partner) => (
          <DropdownMenuItem
            className="cursor-pointer"
            key={partner.id}
            onSelect={() => handlePartnerSelect(partner.id)}
          >
            <span
              className="grid size-8 shrink-0 place-items-center rounded-md border border-zinc-200"
              style={{ backgroundColor: partner.color }}
            >
              {partner.logo === "mcards" ? (
                <MCardsLogo className="h-3.5 w-6" color="#ffffff" />
              ) : (
                <span
                  className="grid size-full place-items-center rounded-md text-white"
                  style={{ backgroundColor: partner.color }}
                >
                  <Building2 className="size-3.5" />
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{partner.name}</span>
              <span className="block truncate text-xs text-zinc-500">{partner.descriptor}</span>
            </span>
            {partner.id === currentPartner.id ? (
              <span className="size-2 rounded-full bg-zinc-950" aria-hidden="true" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DistributorSidebarIdentity({ scope }: { scope: string }) {
  const currentDistributor = distributors.find((distributor) => distributor.name === scope);
  const CurrentDistributorIcon = currentDistributor ? distributorTypeIcons[currentDistributor.type] : Building2;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hidden w-full items-center gap-3 rounded-md px-2.5 pb-4 pt-2 text-left outline-none hover:bg-[var(--app-sidebar-hover)] lg:flex">
        <div
          className="grid size-9 shrink-0 place-items-center rounded-full text-sm font-bold text-white"
          style={{ backgroundColor: currentDistributor?.brand.primary ?? "#db2777" }}
        >
          <CurrentDistributorIcon className="size-4" />
        </div>
        <p className="min-w-0 flex-1 truncate text-lg font-semibold text-[var(--app-sidebar-text)]">{scope}</p>
        <ChevronDown className="size-4 shrink-0 text-[var(--app-muted)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {distributors.map((distributor) => {
          const DistributorIcon = distributorTypeIcons[distributor.type];

          return (
            <DropdownMenuItem asChild key={distributor.id}>
              <Link href={routes.distributorAdmin(distributor.slug)} className="flex items-center gap-3">
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-white"
                  style={{ backgroundColor: distributor.brand.primary }}
                >
                  <DistributorIcon className="size-3.5" />
                </span>
                <span className="min-w-0 truncate font-medium">{distributor.name}</span>
              </Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PoweredByMCards() {
  return (
    <div className="hidden border-t border-[var(--app-border)] px-4 py-4 lg:block">
      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-[var(--app-muted)]">Powered by</p>
      <Link href={routes.home} className="inline-flex items-center" aria-label="Powered by mCards">
        <MCardsLogo className="h-5 w-[100px] opacity-55 grayscale" color="#71717a" />
      </Link>
    </div>
  );
}

function isNavItemActive(pathname: string, href: string, index: number) {
  return pathname === href || (index > 0 && pathname.startsWith(`${href}/`));
}

export function AdminSection({
  title,
  description,
  actions,
  children,
  className,
}: {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("overflow-hidden rounded-lg border border-[var(--app-border)] bg-[var(--app-card-bg)] shadow-[var(--app-shadow)]", className)}>
      {(title || description || actions) ? (
        <div className="flex flex-col gap-3 border-b border-[var(--app-border)] bg-white px-4 py-3 md:flex-row md:items-start md:justify-between">
          <div>
            {title ? <h2 className="font-semibold">{title}</h2> : null}
            {description ? <p className="mt-1 text-sm text-[var(--app-muted)]">{description}</p> : null}
          </div>
          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function SidebarLink({ item, active }: { item: AdminNavItem; active: boolean }) {
  const Icon = icons[item.icon];
  return (
    <Link
      href={item.href}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium text-[color:rgb(24_24_27_/_0.75)] hover:bg-[var(--app-sidebar-hover)] hover:text-[var(--app-text)] hover:shadow-sm",
        active && "bg-[var(--app-card-bg)] text-[var(--app-text)] shadow-sm ring-1 ring-[var(--app-border)]",
      )}
    >
      <Icon className="size-3.5" />
      <span className="whitespace-nowrap">{item.label}</span>
    </Link>
  );
}
