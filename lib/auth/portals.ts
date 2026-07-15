import { routes } from "@/lib/network-builder/routes";

export type Portal = "user" | "partner" | "network";

export const portalConfig = {
  user: {
    label: "Cardholder",
    title: "Welcome to your card network",
    description: "Sign in to see your card, rewards, and latest activity.",
    entryPath: "/",
    homePath: routes.distributorApp("nova-market"),
  },
  partner: {
    label: "Partner Admin",
    title: "Manage your partner network",
    description: "Review network performance, onboard organizations, and govern every program.",
    entryPath: "/partner-admin",
    homePath: routes.partnerAdmin,
  },
  network: {
    label: "Network Admin",
    title: "Run your card program",
    description: "Manage cardholders, campaigns, branding, and day-to-day network activity.",
    entryPath: "/network-admin",
    homePath: routes.distributorAdmin("nova-market"),
  },
} as const;

export function canAccessPortal(portal: Portal, role: unknown) {
  if (typeof role !== "string") return false;

  if (portal === "partner") return role === "partner_admin" || role === "admin";
  if (portal === "network") {
    return role === "network_admin" || role === "partner_admin" || role === "admin";
  }

  return role === "user" || role === "cardholder";
}

export function homeForRole(role: unknown) {
  if (role === "partner_admin" || role === "admin") return portalConfig.partner.homePath;
  if (role === "network_admin") return portalConfig.network.homePath;
  return portalConfig.user.homePath;
}

export function safeCallbackUrl(value: string | null | undefined) {
  if (!value?.startsWith("/") || value.startsWith("//")) return null;
  return value;
}
