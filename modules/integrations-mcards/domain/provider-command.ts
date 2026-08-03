export const providerCommandKinds = [
  'distributor_styling',
  'distributor_feature_add',
  'distributor_feature_update',
  'distributor_feature_remove',
  'distributor_feature_order',
  'distributor_asset_publish',
  'admin_feature_create',
  'admin_feature_update',
  'admin_feature_asset_publish',
  'admin_feature_asset_remove',
  'admin_feature_distribution_update',
  'admin_feature_syndication_update',
  'admin_feature_syndication_remove',
  'marketer_assignment_create',
  'marketer_assignment_update',
  'marketer_assignment_remove',
  'marketer_syndication_settings_update',
  'cardholder_profile_update',
  'card_status_update',
  'webhook_create',
  'webhook_update',
  'webhook_delete',
] as const;
export type ProviderCommandKind = (typeof providerCommandKinds)[number];

export const providerFeatureReconciliationStatuses = [
  'planning',
  'running',
  'partial',
  'reconciled',
  'failed',
  'ambiguous',
] as const;
export type ProviderFeatureReconciliationStatus =
  (typeof providerFeatureReconciliationStatuses)[number];

export const providerFeatureReconciliationCardStatuses = [
  'pending',
  'running',
  'reconciled',
  'action_required',
  'failed',
] as const;
export type ProviderFeatureReconciliationCardStatus =
  (typeof providerFeatureReconciliationCardStatuses)[number];

export const providerCommandScopeTypes = ['distributor', 'platform'] as const;
export type ProviderCommandScopeType =
  (typeof providerCommandScopeTypes)[number];

export const providerCommandStatuses = [
  'prepared',
  'dispatching',
  'succeeded',
  'failed',
  'ambiguous',
  'reconciled',
] as const;
export type ProviderCommandStatus = (typeof providerCommandStatuses)[number];

export const providerCommandReconciliationStatuses = [
  'not_started',
  'pending',
  'matched',
  'divergent',
  'manual_required',
] as const;
export type ProviderCommandReconciliationStatus =
  (typeof providerCommandReconciliationStatuses)[number];

export const configurationAssetPurposes = [
  'mcash_icon',
  'splash_screen',
] as const;
export type ConfigurationAssetPurpose =
  (typeof configurationAssetPurposes)[number];

export const configurationAssetScanStatuses = [
  'pending',
  'clean',
  'rejected',
] as const;
export type ConfigurationAssetScanStatus =
  (typeof configurationAssetScanStatuses)[number];

export const configurationAssetStatuses = [
  'staged',
  'ready',
  'publishing',
  'published',
  'failed',
  'retired',
] as const;
export type ConfigurationAssetStatus =
  (typeof configurationAssetStatuses)[number];

export const providerFeatureAssetPurposes = [
  'display_icon',
  'secondary_display_icon',
  'feature_campaign_image',
  'banner_image',
] as const;
export type ProviderFeatureAssetPurpose =
  (typeof providerFeatureAssetPurposes)[number];

export class ProviderCommandInvariantError extends Error {
  constructor(
    message = 'Provider command conflicts with current state',
    public readonly code = 'provider_command_conflict'
  ) {
    super(message);
    this.name = 'ProviderCommandInvariantError';
  }
}
