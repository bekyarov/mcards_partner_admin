export type Portal = "partner" | "distributor";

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
  if (!value?.startsWith("/") || value.startsWith("//")) return null;
  return value;
}
