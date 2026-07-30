import type { AdminNavItem } from "@/components/admin/admin-frame";
import { routes } from "@/lib/network-builder/routes";

export function partnerAdminNav(): AdminNavItem[] {
  return [
    { label: "Dashboard", href: routes.partnerAdmin, icon: "dashboard", section: "Operations", requiredPermission: "partner.organization.read" },
    { label: "Distributors", href: routes.distributors, icon: "building", section: "Operations", requiredPermission: "partner.distributors.read" },
    { label: "Provider", href: routes.partnerProvider, icon: "activity", section: "Operations", requiredPermission: "partner.integrations.read" },
    { label: "Moderation", href: routes.partnerModeration, icon: "moderation", section: "Operations", requiredPermission: "distributor.moderation.read" },
    { label: "Transactions", href: routes.partnerTransactions, icon: "transactions", section: "Operations", requiredPermission: "partner.analytics.read" },
    { label: "Analytics", href: routes.partnerAnalytics, icon: "analytics", section: "Operations", requiredPermission: "partner.analytics.read" },
    { label: "Site Builder", href: routes.networkLandingEditor, icon: "landing", section: "Tools", requiredPermission: "partner.sites.read" },
    { label: "User Management", href: routes.partnerUsers, icon: "team", section: "Tools", requiredPermission: "partner.members.read" },
    { label: "Audit", href: "/networks/admin/history", icon: "history", section: "Tools", requiredPermission: "partner.audit.read" },
    { label: "Settings", href: routes.partnerSettings, icon: "settings", section: "Tools", requiredPermission: "partner.organization.update" },
  ];
}

export function distributorAdminNav(slug: string): AdminNavItem[] {
  return [
    { label: "Overview", verticalKey: "overview", href: routes.distributorAdmin(slug), icon: "dashboard", section: "Operations", requiredPermission: "distributor.organization.read" },
    { label: "Cardholders", verticalKey: "cardholders", href: routes.distributorCardholders(slug), icon: "team", section: "Operations", requiredPermission: "distributor.cardholders.read" },
    { label: "Promote", verticalKey: "promote", href: routes.distributorPromote(slug), icon: "promote", section: "Operations", requiredPermission: "distributor.campaigns.read", prototypeOnly: true },
    { label: "Campaigns", verticalKey: "campaigns", href: routes.distributorCampaigns(slug), icon: "campaigns", section: "Operations", requiredPermission: "distributor.campaigns.read" },
    { label: "Benefits", verticalKey: "benefits", href: routes.distributorPerks(slug), icon: "perks", section: "Operations", requiredPermission: "distributor.configuration.read" },
    { label: "Activity", verticalKey: "activity", href: routes.distributorTransactions(slug), icon: "transactions", section: "Operations", requiredPermission: "distributor.transactions.read" },
    { label: "Analytics", verticalKey: "analytics", href: routes.distributorAnalytics(slug), icon: "analytics", section: "Operations", requiredPermission: "distributor.analytics.read" },
    { label: "Site Builder", verticalKey: "site", href: routes.distributorLandingEditor(slug), icon: "landing", section: "Tools", requiredPermission: "distributor.sites.read" },
    { label: "Card", verticalKey: "card", href: routes.distributorCard(slug), icon: "card", section: "Tools", requiredPermission: "distributor.configuration.read" },
    { label: "App Marketplace", verticalKey: "app_marketplace", href: routes.distributorFeatures(slug), icon: "features", section: "Tools", requiredPermission: "distributor.configuration.read", prototypeOnly: true },
    { label: "Team", verticalKey: "team", href: routes.distributorTeam(slug), icon: "team", section: "Tools", requiredPermission: "distributor.members.read" },
    { label: "Audit", verticalKey: "audit", href: routes.distributorHistory(slug), icon: "history", section: "Tools", requiredPermission: "distributor.audit.read" },
    { label: "Settings", verticalKey: "settings", href: routes.distributorSettings(slug), icon: "settings", section: "Tools", requiredPermission: "distributor.organization.read" },
  ];
}
