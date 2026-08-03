export const featureSurfaces = [
  'configuration',
  'operational_module',
  'cardholder_app',
] as const;

export type FeatureSurface = (typeof featureSurfaces)[number];

/**
 * Safe local fallbacks only. Provider title, description, category and image
 * observations remain connection-scoped and are joined by application DTOs.
 */
export type FeatureCatalogPresentation = {
  iconKey?: string;
  fallbackColor?: string;
};

export const featureCatalogPurposes = [
  'agency_provisioning',
  'agency_features',
  'distributor_marketplace',
] as const;
export type FeatureCatalogPurpose = (typeof featureCatalogPurposes)[number];

export type FeatureCatalogItem = {
  key: string;
  name: string;
  description: string | null;
  category: string;
  surface: FeatureSurface;
  required: boolean;
  availability: 'available' | 'restricted';
  presentation: FeatureCatalogPresentation;
  configurationSchemaVersion: number;
};

export const agencyFeaturePolicySources = [
  'provisioning',
  'agency_management',
  'governance_transfer',
] as const;
export type AgencyFeaturePolicySource =
  (typeof agencyFeaturePolicySources)[number];

export const agencyFeatureProviderReconciliationStatuses = [
  'mapping_required',
  'admin_required',
  'assignment_required',
  'card_reconciliation_required',
  'cleanup_pending',
  'reconciled',
  'divergent',
  'blocked',
] as const;
export type AgencyFeatureProviderReconciliationStatus =
  (typeof agencyFeatureProviderReconciliationStatuses)[number];

export const agencyFeatureProviderOperations = [
  'read_only_observation',
  'admin_syndication_reconcile',
  'marketer_assignment_reconcile',
  'distributor_card_reconcile',
  'distributor_card_cleanup',
] as const;
export type AgencyFeatureProviderOperation =
  (typeof agencyFeatureProviderOperations)[number];
