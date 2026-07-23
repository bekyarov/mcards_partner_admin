import type { AdminNavItem } from "@/components/admin/admin-frame";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { distributors } from "@/lib/network-builder/fixtures";
import { routes } from "@/lib/network-builder/routes";

export function partnerAdminNav(): AdminNavItem[] {
  return [
    { label: "Dashboard", href: routes.partnerAdmin, icon: "dashboard", section: "Operations" },
    { label: "Distributors", href: routes.distributors, icon: "building", section: "Operations" },
    { label: "Moderation", href: routes.partnerModeration, icon: "moderation", section: "Operations" },
    { label: "Transactions", href: routes.partnerTransactions, icon: "transactions", section: "Operations" },
    { label: "Paygraph", href: routes.partnerPaygraph, icon: "paygraph", section: "Operations" },
    { label: "Analytics", href: routes.partnerAnalytics, icon: "analytics", section: "Operations" },
    { label: "Landing Page", href: routes.networkLandingEditor, icon: "landing", section: "Tools" },
    { label: "User Management", href: routes.partnerUsers, icon: "team", section: "Tools" },
    { label: "Settings", href: routes.partnerSettings, icon: "settings", section: "Tools" },
  ];
}

export function distributorAdminNav(slug: string): AdminNavItem[] {
  const distributor = distributors.find((item) => item.slug === slug);
  const profile = getDistributorVerticalProfile(distributor?.type ?? "retail");

  return [
    { label: "Overview", href: routes.distributorAdmin(slug), icon: "dashboard", section: "Operations" },
    { label: capitalize(profile.memberPlural), href: routes.distributorCardholders(slug), icon: "team", section: "Operations" },
    { label: "Promote", href: routes.distributorPromote(slug), icon: "promote", section: "Operations" },
    ...profile.engagementModules
      .filter((module) => module.key !== "messages")
      .map((module) => ({
        label: module.label,
        href: module.key === "campaigns" ? routes.distributorCampaigns(slug) : routes.distributorPerks(slug),
        icon: module.icon,
        section: "Operations",
      })),
    { label: "Activity", href: routes.distributorTransactions(slug), icon: "transactions", section: "Operations" },
    { label: "Site", href: routes.distributorLandingEditor(slug), icon: "landing", section: "Tools" },
    { label: "Card", href: routes.distributorCard(slug), icon: "card", section: "Tools" },
    { label: "App Marketplace", href: routes.distributorFeatures(slug), icon: "features", section: "Tools" },
    { label: "Team", href: routes.distributorTeam(slug), icon: "team", section: "Tools" },
  ];
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
