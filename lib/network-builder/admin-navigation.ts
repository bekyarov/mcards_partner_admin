import type { AdminNavItem } from "@/components/admin/admin-frame";
import { routes } from "@/lib/network-builder/routes";

export function partnerAdminNav(): AdminNavItem[] {
  return [
    { label: "Dashboard", href: routes.partnerAdmin, icon: "dashboard", section: "Operations", requiredPermission: "partner.organization.read" },
    { label: "Distributors", href: routes.distributors, icon: "building", section: "Operations", requiredPermission: "partner.distributors.read" },
    { label: "Provider", href: routes.partnerProvider, icon: "activity", section: "Operations", requiredPermission: "partner.integrations.read" },
    { label: "Moderation", href: routes.partnerModeration, icon: "moderation", section: "Operations", requiredPermission: "distributor.moderation.read", prototypeOnly: true },
    { label: "Transactions", href: routes.partnerTransactions, icon: "transactions", section: "Operations", requiredPermission: "partner.analytics.read" },
    { label: "Analytics", href: routes.partnerAnalytics, icon: "analytics", section: "Operations", requiredPermission: "partner.analytics.read" },
    { label: "Landing Page", href: routes.networkLandingEditor, icon: "landing", section: "Tools", requiredPermission: "partner.organization.update", prototypeOnly: true },
    { label: "User Management", href: routes.partnerUsers, icon: "team", section: "Tools", requiredPermission: "partner.members.read" },
    { label: "Audit", href: "/networks/admin/history", icon: "history", section: "Tools", requiredPermission: "partner.audit.read" },
    { label: "Settings", href: routes.partnerSettings, icon: "settings", section: "Tools", requiredPermission: "partner.organization.update" },
  ];
}

export function distributorAdminNav(slug: string): AdminNavItem[] {
  return [
    { label: "Overview", href: routes.distributorAdmin(slug), icon: "dashboard", section: "Operations", requiredPermission: "distributor.organization.read" },
    { label: "Cardholders", href: routes.distributorCardholders(slug), icon: "team", section: "Operations", requiredPermission: "distributor.cardholders.read" },
    { label: "Promote", href: routes.distributorPromote(slug), icon: "promote", section: "Operations", requiredPermission: "distributor.campaigns.read", prototypeOnly: true },
    { label: "Campaigns", href: routes.distributorCampaigns(slug), icon: "campaigns", section: "Operations", requiredPermission: "distributor.campaigns.read" },
    { label: "Perks", href: routes.distributorPerks(slug), icon: "perks", section: "Operations", requiredPermission: "distributor.campaigns.read" },
    { label: "Activity", href: routes.distributorTransactions(slug), icon: "transactions", section: "Operations", requiredPermission: "distributor.transactions.read" },
    { label: "Analytics", href: routes.distributorAnalytics(slug), icon: "analytics", section: "Operations", requiredPermission: "distributor.analytics.read" },
    { label: "Site", href: routes.distributorLandingEditor(slug), icon: "landing", section: "Tools", requiredPermission: "distributor.sites.read", prototypeOnly: true },
    { label: "Card", href: routes.distributorCard(slug), icon: "card", section: "Tools", requiredPermission: "distributor.configuration.read" },
    { label: "App Marketplace", href: routes.distributorFeatures(slug), icon: "features", section: "Tools", requiredPermission: "distributor.configuration.read", prototypeOnly: true },
    { label: "Team", href: routes.distributorTeam(slug), icon: "team", section: "Tools", requiredPermission: "distributor.members.read" },
    { label: "Audit", href: routes.distributorHistory(slug), icon: "history", section: "Tools", requiredPermission: "distributor.audit.read" },
    { label: "Settings", href: routes.distributorSettings(slug), icon: "settings", section: "Tools", requiredPermission: "distributor.organization.read" },
  ];
}
