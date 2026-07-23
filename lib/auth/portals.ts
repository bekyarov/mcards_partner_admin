export type Portal = "partner" | "distributor";
export type PortalAudience = "partner_admin" | "cardholder";

export const portalConfig = {
  partner: {
    label: "Partner",
    title: "Manage your partner network",
    description: "Review network performance, onboard organizations, and govern every program.",
    entryPath: "/?portal=partner",
  },
  distributor: {
    label: "Distributor",
    title: "Run your card program",
    description: "Manage cardholders, campaigns, branding, and day-to-day network activity.",
    entryPath: "/?portal=distributor",
  },
} as const;

export function safeCallbackUrl(value: string | null | undefined) {
  if (
    !value?.startsWith("/")
    || value.startsWith("//")
    || value.includes("\\")
    || /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return null;
  }
  try {
    const parsed = new URL(value, "https://partner-admin.invalid");
    return parsed.origin === "https://partner-admin.invalid"
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : null;
  } catch {
    return null;
  }
}

export function canEnterPortalAudience(input: {
  audience: PortalAudience;
  accessibleOrganizationCount: number;
  activeCardholderBindingCount: number;
}) {
  return input.audience === "partner_admin"
    ? input.accessibleOrganizationCount > 0
    : input.activeCardholderBindingCount > 0;
}
