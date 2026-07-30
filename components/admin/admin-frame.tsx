"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
  Activity,
  BarChart3,
  Building2,
  ChevronDown,
  Clock3,
  CreditCard,
  DollarSign,
  Gift,
  History,
  Home,
  Eye,
  LayoutDashboard,
  Loader2,
  Megaphone,
  MessageSquare,
  Settings,
  Settings2,
  ShieldCheck,
  Save,
  Send,
  SlidersHorizontal,
  Smartphone,
  UsersRound,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { MCardsLogo } from "@/components/shared/mcards-logo";
import { useWorkspace } from "@/components/auth/workspace-provider";
import { routes } from "@/lib/network-builder/routes";
import type { Role } from "@/lib/network-builder/types";
import type { PermissionKey } from "@/modules/identity-access/domain/catalog";
import type { DistributorNavigationKey } from "@/modules/organizations";
import { VerticalIcon } from "@/components/admin/vertical-icon";
import { cn } from "@/lib/utils";
import {
  adminQueryKeys,
  prefetchAdminNavigation,
} from "@/lib/client/admin-query";
import { AccountMenu } from "@/components/auth/account-menu";
import {
  AdminWorkspaceChromeProvider,
  adminWorkspaceInspectorSlotId,
  adminWorkspaceToolbarSlotId,
  type AdminWorkspaceChrome,
} from "@/components/admin/immersive-workspace";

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
  requiredPermission?: PermissionKey;
  prototypeOnly?: boolean;
  verticalKey?: DistributorNavigationKey;
};

type AdminShellProps = {
  children: React.ReactNode;
  navItems: AdminNavItem[];
  role: Role;
  scope: string;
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
  perks: Gift,
  promote: Megaphone,
  settings: Settings,
  team: UsersRound,
  transactions: Clock3,
  app: Smartphone,
};

export function AdminShell({
  children,
  navItems,
  role,
  scope,
}: AdminShellProps) {
  const pathname = usePathname();
  const [workspaceChrome, setWorkspaceChrome] =
    useState<AdminWorkspaceChrome | null>(null);
  const routeWorkspaceChrome =
    pathname === routes.networkLandingEditor ||
    /^\/networks\/[^/]+\/admin\/landing$/.test(pathname)
      ? ({ mode: "immersive", inspectorWidth: "normal" } as const)
      : null;
  const effectiveWorkspaceChrome = workspaceChrome ?? routeWorkspaceChrome;
  const handleWorkspaceChromeChange = useCallback(
    (chrome: AdminWorkspaceChrome | null) => {
      setWorkspaceChrome(chrome);
    },
    []
  );
  const workspaceContext = useWorkspace();
  const effectiveNavItems = applyVerticalNavigationLabels(
    navItems,
    workspaceContext?.selectedWorkspace.experience?.navigationLabels
  );
  const visibleNavItems = workspaceContext
    ? effectiveNavItems
        .filter(
          ({ requiredPermission }) =>
            !requiredPermission ||
            workspaceContext.selectedWorkspace.permissionKeys.includes(
              requiredPermission
            )
        )
        .filter(({ prototypeOnly }) => !prototypeOnly)
    : effectiveNavItems;
  const groupedNavItems = visibleNavItems.reduce<
    { section?: string; items: AdminNavItem[] }[]
  >((groups, item) => {
    const section = item.section;
    const group = groups.find((current) => current.section === section);
    if (group) {
      group.items.push(item);
      return groups;
    }

    return [...groups, { section, items: [item] }];
  }, []);
  const hasNavSections = visibleNavItems.some((item) => item.section);
  const isNetworkAdmin = role === "network_admin";
  const supportElevated = Boolean(
    workspaceContext?.selectedWorkspace.accessPaths.includes("platform") &&
      workspaceContext.selectedWorkspace.roleTemplateKeys.includes(
        "platform_support"
      )
  );

  return (
    <AdminWorkspaceChromeProvider
      onChromeChange={handleWorkspaceChromeChange}
    >
      <div className="min-h-screen bg-[var(--app-bg)] text-[var(--app-text)]">
        <div
          className={cn(
            "grid lg:grid-cols-[260px_minmax(0,1fr)]",
            effectiveWorkspaceChrome &&
              "lg:h-screen lg:grid-rows-[64px_minmax(0,1fr)] lg:overflow-hidden",
            effectiveWorkspaceChrome?.inspectorWidth === "normal" &&
              "lg:grid-cols-[260px_minmax(0,1fr)_420px]",
            effectiveWorkspaceChrome?.inspectorWidth === "wide" &&
              "lg:grid-cols-[260px_minmax(0,1fr)_560px]"
          )}
        >
        <aside
          className={cn(
            "border-b border-[var(--app-border)] bg-[var(--app-sidebar-bg)] text-[var(--app-sidebar-text)] lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r",
            effectiveWorkspaceChrome && "lg:row-span-2"
          )}
        >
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
              {isNetworkAdmin ? (
                <DistributorSidebarIdentity scope={scope} />
              ) : (
                <PartnerSidebarIdentity scope={scope} />
              )}
              {hasNavSections
                ? groupedNavItems.map((group) => (
                    <div
                      className="flex shrink-0 gap-1 lg:flex-col"
                      key={group.section ?? "primary"}
                    >
                      {group.section ? (
                        <p className="hidden px-2.5 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--app-muted)] lg:block">
                          {group.section}
                        </p>
                      ) : null}
                      {group.items.map((item) => (
                        <SidebarLink
                          key={item.href}
                          item={item}
                          active={isNavItemActive(
                            pathname,
                            item.href,
                            effectiveNavItems.indexOf(item)
                          )}
                        />
                      ))}
                    </div>
                  ))
                : visibleNavItems.map((item) => (
                    <SidebarLink
                      key={item.href}
                      item={item}
                      active={isNavItemActive(
                        pathname,
                        item.href,
                        effectiveNavItems.indexOf(item)
                      )}
                    />
                  ))}
            </div>
            <div className="mt-auto shrink-0">
              <AccountMenu
                portal={isNetworkAdmin ? "distributor" : "partner"}
                role={role}
              />
              {isNetworkAdmin ? <PoweredByMCards /> : null}
            </div>
          </div>
        </aside>

        <header
          className={cn(
            "min-w-0 border-b border-[var(--app-border)] bg-white lg:col-start-2 lg:items-center lg:justify-end lg:px-4",
            effectiveWorkspaceChrome
              ? "flex overflow-x-auto px-2 lg:col-span-2"
              : "hidden"
          )}
        >
          <div
            className="flex min-h-16 w-full items-center justify-end"
            id={adminWorkspaceToolbarSlotId}
          >
            {routeWorkspaceChrome && !workspaceChrome ? (
              <div className="flex w-full items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {isNetworkAdmin ? "Distributor site" : "Agency site"}
                  </p>
                  <p className="truncate text-xs text-zinc-500">
                    {scope} · Opening the site builder…
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {workspaceContext?.selectedWorkspace.permissionKeys.includes(
                    isNetworkAdmin
                      ? "distributor.sites.write"
                      : "partner.sites.write"
                  ) ? (
                    <Button aria-label="Save draft" disabled size="icon" variant="outline">
                      <Save className="size-4" />
                    </Button>
                  ) : null}
                  <Button disabled size="sm" variant="outline">
                    <Loader2 className="size-4 animate-spin" />
                    Loading
                  </Button>
                  {workspaceContext?.selectedWorkspace.permissionKeys.includes(
                    isNetworkAdmin
                      ? "distributor.sites.preview"
                      : "partner.sites.preview"
                  ) ? (
                    <Button disabled size="sm" variant="outline">
                      <Eye className="size-4" />
                      Preview
                    </Button>
                  ) : null}
                  {workspaceContext?.selectedWorkspace.permissionKeys.includes(
                    isNetworkAdmin
                      ? "distributor.sites.submit"
                      : "partner.sites.publish"
                  ) ? (
                    <Button disabled size="sm">
                      <Send className="size-4" />
                      {isNetworkAdmin ? "Submit" : "Publish"}
                    </Button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>
        </header>

        <main
          className={cn(
            "min-w-0 bg-[var(--app-bg)] px-4 py-6 lg:col-start-2 lg:px-8",
            effectiveWorkspaceChrome &&
              "overflow-hidden p-0 lg:row-start-2 lg:p-0"
          )}
        >
          <div
            className={cn(
              "mx-auto w-full",
              isNetworkAdmin && !effectiveWorkspaceChrome && "max-w-[1440px]",
              effectiveWorkspaceChrome && "h-full max-w-none"
            )}
          >
            {supportElevated ? (
              <div
                aria-live="polite"
                className="mb-6 rounded-lg border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-900"
                role="status"
              >
                Support-elevated session. Access is time-limited,
                permission-bounded, rechecked on every request, and audited.
              </div>
            ) : null}
            {children}
          </div>
        </main>

        <aside
          className={cn(
            "hidden min-w-0 border-l border-[var(--app-border)] bg-white lg:col-start-3 lg:row-start-2",
            effectiveWorkspaceChrome && "lg:block"
          )}
        >
          <div
            className="h-full min-h-0"
            id={adminWorkspaceInspectorSlotId}
          />
        </aside>
        </div>
      </div>
    </AdminWorkspaceChromeProvider>
  );
}

export function AdminFrame({
  children,
  navItems,
  title,
  description,
  actions,
  hidePageHeader = false,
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
  breadcrumbs?: React.ReactNode;
  preferProvidedTitle?: boolean;
}) {
  const pathname = usePathname();
  const workspaceContext = useWorkspace();
  const effectiveNavItems = applyVerticalNavigationLabels(
    navItems,
    workspaceContext?.selectedWorkspace.experience?.navigationLabels
  );
  const visibleNavItems = workspaceContext
    ? effectiveNavItems.filter(
        ({ requiredPermission }) =>
          !requiredPermission ||
          workspaceContext.selectedWorkspace.permissionKeys.includes(
            requiredPermission
          )
      ).filter(({ prototypeOnly }) => !prototypeOnly)
    : effectiveNavItems;
  const requestedNavItem = effectiveNavItems.find((item, index) =>
    isNavItemActive(pathname, item.href, index)
  );
  const activeNavItem = visibleNavItems.find((item) => item === requestedNavItem);
  const pageForbidden = Boolean(
    workspaceContext &&
      requestedNavItem?.requiredPermission &&
      !workspaceContext.selectedWorkspace.permissionKeys.includes(
        requestedNavItem.requiredPermission
      )
  );
  const pageUnavailable = Boolean(
    workspaceContext && requestedNavItem?.prototypeOnly
  );
  const pageTitle = preferProvidedTitle ? title : activeNavItem?.label ?? title;

  return (
    <>
      {!hidePageHeader ? (
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
          <div className="min-w-0">
            {breadcrumbs ? <div className="mb-2">{breadcrumbs}</div> : null}
            <h1 className="text-3xl font-semibold tracking-normal text-[var(--app-text)]">
              {pageTitle}
            </h1>
            {description ? (
              <p className="mt-2 max-w-3xl text-sm leading-6 text-[var(--app-muted)]">
                {description}
              </p>
            ) : null}
          </div>
          {!pageForbidden && !pageUnavailable && actions ? (
            <div className="flex shrink-0 flex-wrap gap-2">{actions}</div>
          ) : null}
        </div>
      ) : null}
      {pageUnavailable ? (
        <section className="rounded-lg border border-zinc-200 bg-white p-6">
          <h2 className="font-semibold text-zinc-950">
            Module not connected yet
          </h2>
          <p className="mt-2 text-sm leading-6 text-zinc-600">
            This product module remains outside the production baseline until
            its persisted vertical slice is implemented.
          </p>
        </section>
      ) : pageForbidden ? (
        <section className="rounded-lg border border-amber-200 bg-amber-50 p-6">
          <h2 className="font-semibold text-amber-950">Access not granted</h2>
          <p className="mt-2 text-sm leading-6 text-amber-800">
            Your active organization role does not include permission to view
            this area.
          </p>
        </section>
      ) : (
        children
      )}
    </>
  );
}

function PartnerSidebarIdentity({ scope }: { scope: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [isPending, startTransition] = useTransition();
  const workspaceContext = useWorkspace();
  const currentPartner =
    workspaceContext?.selectedWorkspace.type === "partner"
      ? workspaceContext.selectedWorkspace
      : null;
  const partnerOrganizations =
    workspaceContext?.workspaces.filter(({ type }) => type === "partner") ?? [];

  const handlePartnerSelect = (organizationId: string) => {
    if (organizationId === currentPartner?.organizationId) return;
    startTransition(async () => {
      const response = await fetch("/api/v1/session/organization", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId, organizationType: "partner" }),
      });
      if (!response.ok) return;
      const result = (await response.json()) as { redirectTo: string };
      queryClient.removeQueries({ queryKey: adminQueryKeys.all });
      if (result.redirectTo === pathname) {
        router.refresh();
      } else {
        router.push(result.redirectTo);
      }
    });
  };

  if (!currentPartner) {
    return (
      <div className="mb-3 hidden items-center gap-3 rounded-md border border-[var(--app-border)] bg-[var(--app-card-bg)] px-2.5 py-2 lg:flex">
        <span className="grid size-9 place-items-center rounded-md bg-zinc-950 text-white"><Building2 className="size-4" /></span>
        <span className="min-w-0"><span className="block truncate text-sm font-semibold">{scope}</span><span className="block text-xs text-[var(--app-muted)]">Partner workspace</span></span>
      </div>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="mb-3 hidden w-full items-center gap-3 rounded-md border border-[var(--app-border)] bg-[var(--app-card-bg)] px-2.5 py-2 text-left shadow-sm outline-none hover:bg-[var(--app-sidebar-hover)] lg:flex">
        <div
          className="grid size-9 shrink-0 place-items-center rounded-md border border-[var(--app-border)] bg-zinc-950 text-white"
        >
          <Building2 className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-[var(--app-sidebar-text)]">{currentPartner.name}</p>
          <p className="truncate text-xs text-[var(--app-muted)]">{formatRoleSummary(currentPartner.roleTemplateKeys)}</p>
        </div>
        <ChevronDown className="size-4 shrink-0 text-[var(--app-muted)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72">
        {partnerOrganizations.map((partner) => (
          <DropdownMenuItem
            className="cursor-pointer"
            disabled={isPending}
            key={partner.organizationId}
            onSelect={() => handlePartnerSelect(partner.organizationId)}
          >
            <span
              className="grid size-8 shrink-0 place-items-center rounded-md border border-zinc-200 bg-zinc-950 text-white"
            >
              <Building2 className="size-3.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{partner.name}</span>
              <span className="block truncate text-xs text-zinc-500">{formatRoleSummary(partner.roleTemplateKeys)}</span>
            </span>
            {partner.organizationId === currentPartner.organizationId ? (
              <span className="size-2 rounded-full bg-zinc-950" aria-hidden="true" />
            ) : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DistributorSidebarIdentity({ scope }: { scope: string }) {
  const workspaceContext = useWorkspace();
  const queryClient = useQueryClient();
  const currentDistributor =
    workspaceContext?.selectedWorkspace.type === "distributor"
      ? workspaceContext.selectedWorkspace
      : null;
  const distributors =
    workspaceContext?.workspaces.filter(({ type }) => type === "distributor") ?? [];
  const currentIconKey = currentDistributor?.experience?.vertical.iconKey;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger className="hidden w-full items-center gap-3 rounded-md px-2.5 pb-4 pt-2 text-left outline-none hover:bg-[var(--app-sidebar-hover)] lg:flex">
        <div
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[#17324d] text-sm font-bold text-white"
        >
          {currentIconKey ? (
            <VerticalIcon className="size-4" iconKey={currentIconKey} />
          ) : (
            <Building2 className="size-4" />
          )}
        </div>
        <p className="min-w-0 flex-1 truncate text-lg font-semibold text-[var(--app-sidebar-text)]">{currentDistributor?.name ?? scope}</p>
        <ChevronDown className="size-4 shrink-0 text-[var(--app-muted)]" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        {distributors.map((distributor) => (
            <DropdownMenuItem asChild key={distributor.organizationId}>
              <Link
                href={routes.distributorAdmin(distributor.organizationId)}
                className="flex items-center gap-3"
                onClick={() =>
                  queryClient.removeQueries({ queryKey: adminQueryKeys.all })
                }
              >
                <span
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-[#17324d] text-xs font-bold text-white"
                >
                  {distributor.experience ? (
                    <VerticalIcon
                      className="size-3.5"
                      iconKey={distributor.experience.vertical.iconKey}
                    />
                  ) : (
                    <Building2 className="size-3.5" />
                  )}
                </span>
                <span className="min-w-0 truncate font-medium">{distributor.name}</span>
              </Link>
            </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function applyVerticalNavigationLabels(
  navItems: AdminNavItem[],
  labels:
    | Partial<Record<DistributorNavigationKey, string>>
    | undefined
) {
  if (!labels) return navItems;
  return navItems.map((item) => {
    const label = item.verticalKey
      ? labels[item.verticalKey]
      : undefined;
    return label ? { ...item, label } : item;
  });
}

function formatRoleSummary(roleTemplateKeys: readonly string[]) {
  if (roleTemplateKeys.length === 0) return "No active role";
  return roleTemplateKeys
    .map((role) =>
      role
        .split("_")
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(" ")
    )
    .join(", ");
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
  const router = useRouter();
  const queryClient = useQueryClient();
  const workspace = useWorkspace()?.selectedWorkspace;
  const prefetch = () => {
    router.prefetch(item.href);
    if (!workspace) return;
    void prefetchAdminNavigation(queryClient, {
      href: item.href,
      organizationId: workspace.organizationId,
      organizationType: workspace.type,
    });
  };
  return (
    <Link
      href={item.href}
      onFocus={prefetch}
      onMouseEnter={prefetch}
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
