import { routes } from "@/lib/network-builder/routes";

export type Portal = "partner" | "distributor";

export const portalConfig = {
  partner: {
    label: "Partner",
    title: "Manage your partner network",
    description: "Review network performance, onboard organizations, and govern every program.",
    entryPath: "/?portal=partner",
    homePath: routes.partnerAdmin,
  },
  distributor: {
    label: "Distributor",
    title: "Run your card program",
    description: "Manage cardholders, campaigns, branding, and day-to-day network activity.",
    entryPath: "/?portal=distributor",
    homePath: routes.distributorAdmin("nova-market"),
  },
} as const;

export function canAccessPortal(portal: Portal, role: unknown) {
  if (typeof role !== "string") return false;

  if (portal === "partner") return role === "partner_admin" || role === "admin";
  if (portal === "distributor") {
    return role === "network_admin" || role === "partner_admin" || role === "admin";
  }

  return false;
}

export function homeForRole(role: unknown) {
  if (role === "partner_admin" || role === "admin") return portalConfig.partner.homePath;
  if (role === "network_admin") return portalConfig.distributor.homePath;
  return routes.distributorApp("nova-market");
}

export function safeCallbackUrl(value: string | null | undefined) {
  if (!value?.startsWith("/") || value.startsWith("//")) return null;
  return value;
}
