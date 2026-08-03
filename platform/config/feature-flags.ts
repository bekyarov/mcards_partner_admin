export const serverFeatureFlags = [
  'mcards.commands.distributor_styling',
  'mcards.commands.distributor_features',
  'mcards.commands.admin_feature_update',
  'mcards.commands.admin_distribution',
  'mcards.commands.admin_syndications',
  'mcards.commands.admin_feature_create',
  'mcards.commands.admin_syndication_create',
  'mcards.commands.marketer_assignment_create',
  'mcards.commands.marketer_assignment_update',
  'mcards.commands.marketer_assignment_remove',
  'mcards.commands.marketer_syndication_settings',
  'mcards.commands.cardholder_profile',
  'mcards.commands.card_status',
  'mcards.commands.currency_restrictions',
  'mcards.commands.webhook_subscriptions',
  'mcards.webhook.delivery',
  'mcards.commands.roundups',
] as const;

export type ServerFeatureFlag = (typeof serverFeatureFlags)[number];

/**
 * High-risk flags are exact, server-only names. Missing, malformed, and
 * unknown values fail closed.
 */
export function isServerFeatureEnabled(
  flag: ServerFeatureFlag,
  environment: Readonly<Record<string, string | undefined>> = process.env
) {
  const configured = environment.PARTNER_ADMIN_ENABLED_FLAGS;
  if (!configured) return false;
  const enabled = new Set(
    configured
      .split(',')
      .map((value) => value.trim())
      .filter((value) =>
        (serverFeatureFlags as readonly string[]).includes(value)
      )
  );
  return enabled.has(flag);
}
