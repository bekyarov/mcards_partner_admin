import type { AdminNavItem } from "@/components/v2/admin/admin-frame";
import { getDistributorVerticalProfile } from "@/lib/v2/distributor-profiles";
import { distributors } from "@/lib/v2/fixtures";
import { v2Routes } from "@/lib/v2/routes";

export function groupAdminNav(): AdminNavItem[] {
  return [
    { label: "Dashboard", href: v2Routes.groupAdmin, icon: "dashboard" },
    { label: "Distributors", href: v2Routes.distributors, icon: "building" },
    { label: "Landing Page", href: v2Routes.networkLandingEditor, icon: "landing" },
    { label: "Applications", href: v2Routes.applications, icon: "applications" },
    { label: "Moderation", href: v2Routes.groupModeration, icon: "moderation" },
    { label: "Transactions", href: v2Routes.groupTransactions, icon: "transactions" },
    { label: "Analytics", href: v2Routes.groupAnalytics, icon: "analytics" },
    { label: "User Management", href: v2Routes.groupUsers, icon: "team" },
    { label: "Settings", href: v2Routes.groupSettings, icon: "settings" },
  ];
}

export function distributorAdminNav(slug: string): AdminNavItem[] {
  const distributor = distributors.find((item) => item.slug === slug);
  const profile = getDistributorVerticalProfile(distributor?.type ?? "retail");

  return [
    { label: "Overview", href: v2Routes.distributorAdmin(slug), icon: "dashboard", section: "Operations" },
    { label: capitalize(profile.memberPlural), href: v2Routes.distributorCardholders(slug), icon: "team", section: "Operations" },
    { label: "Messages", href: v2Routes.distributorMessages(slug), icon: "messages", section: "Operations" },
    ...profile.engagementModules
      .filter((module) => module.key !== "messages")
      .map((module) => ({
        label: module.label,
        href: module.key === "campaigns" ? v2Routes.distributorCampaigns(slug) : v2Routes.distributorPerks(slug),
        icon: module.icon,
        section: "Operations",
      })),
    { label: "Activity", href: v2Routes.distributorTransactions(slug), icon: "transactions", section: "Operations" },
    { label: "Site", href: v2Routes.distributorLandingEditor(slug), icon: "landing", section: "Tools" },
    { label: "Card", href: v2Routes.distributorCard(slug), icon: "card", section: "Tools" },
    { label: "App Marketplace", href: v2Routes.distributorFeatures(slug), icon: "features", section: "Tools" },
    { label: "Team", href: v2Routes.distributorTeam(slug), icon: "team", section: "Tools" },
  ];
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
