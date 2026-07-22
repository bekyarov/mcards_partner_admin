import type { AdminNavItem } from "@/components/admin/admin-frame";
import { getDistributorVerticalProfile } from "@/lib/network-builder/distributor-profiles";
import { distributors } from "@/lib/network-builder/fixtures";
import { routes } from "@/lib/network-builder/routes";

export function partnerAdminNav(): AdminNavItem[] {
  return [
    { label: "Dashboard", href: routes.partnerAdmin, icon: "dashboard", section: "Operations", requiredPermission: "partner.organization.read" },
    { label: "Distributors", href: routes.distributors, icon: "building", section: "Operations", requiredPermission: "partner.distributors.read" },
    { label: "Moderation", href: routes.partnerModeration, icon: "moderation", section: "Operations", requiredPermission: "distributor.moderation.read", prototypeOnly: true },
    { label: "Transactions", href: routes.partnerTransactions, icon: "transactions", section: "Operations", requiredPermission: "distributor.transactions.read", prototypeOnly: true },
    { label: "Analytics", href: routes.partnerAnalytics, icon: "analytics", section: "Operations", requiredPermission: "partner.analytics.read", prototypeOnly: true },
    { label: "Landing Page", href: routes.networkLandingEditor, icon: "landing", section: "Tools", requiredPermission: "partner.organization.update", prototypeOnly: true },
    { label: "User Management", href: routes.partnerUsers, icon: "team", section: "Tools", requiredPermission: "partner.members.read" },
    { label: "Settings", href: routes.partnerSettings, icon: "settings", section: "Tools", requiredPermission: "partner.organization.update" },
  ];
}

export function distributorAdminNav(slug: string): AdminNavItem[] {
  const distributor = distributors.find((item) => item.slug === slug);
  const profile = getDistributorVerticalProfile(distributor?.type ?? "retail");

  return [
    { label: "Overview", href: routes.distributorAdmin(slug), icon: "dashboard", section: "Operations", requiredPermission: "distributor.organization.read" },
    { label: capitalize(profile.memberPlural), href: routes.distributorCardholders(slug), icon: "team", section: "Operations", requiredPermission: "distributor.cardholders.read", prototypeOnly: true },
    { label: "Promote", href: routes.distributorPromote(slug), icon: "promote", section: "Operations", requiredPermission: "distributor.campaigns.read", prototypeOnly: true },
    ...profile.engagementModules
      .filter((module) => module.key !== "messages")
      .map((module) => ({
        label: module.label,
        href: module.key === "campaigns" ? routes.distributorCampaigns(slug) : routes.distributorPerks(slug),
        icon: module.icon,
        section: "Operations",
        requiredPermission: "distributor.campaigns.read" as const,
        prototypeOnly: true,
      })),
    { label: "Activity", href: routes.distributorTransactions(slug), icon: "transactions", section: "Operations", requiredPermission: "distributor.transactions.read", prototypeOnly: true },
    { label: "Site", href: routes.distributorLandingEditor(slug), icon: "landing", section: "Tools", requiredPermission: "distributor.sites.read", prototypeOnly: true },
    { label: "Card", href: routes.distributorCard(slug), icon: "card", section: "Tools", requiredPermission: "distributor.configuration.read", prototypeOnly: true },
    { label: "App Marketplace", href: routes.distributorFeatures(slug), icon: "features", section: "Tools", requiredPermission: "distributor.configuration.read", prototypeOnly: true },
    { label: "Team", href: routes.distributorTeam(slug), icon: "team", section: "Tools", requiredPermission: "distributor.members.read" },
    { label: "Settings", href: routes.distributorSettings(slug), icon: "settings", section: "Tools", requiredPermission: "distributor.organization.read" },
  ];
}

function capitalize(value: string) {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}
