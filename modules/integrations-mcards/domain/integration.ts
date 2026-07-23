export const mCardsEnvironments = ['uat', 'production'] as const;
export type MCardsEnvironment = (typeof mCardsEnvironments)[number];

export const externalConnectionStatuses = [
  'draft',
  'active',
  'disabled',
  'retired',
] as const;
export type ExternalConnectionStatus =
  (typeof externalConnectionStatuses)[number];

export const connectionHealthStatuses = [
  'unknown',
  'healthy',
  'degraded',
  'unavailable',
] as const;
export type ConnectionHealthStatus =
  (typeof connectionHealthStatuses)[number];

export const mCardsMappingSetStatuses = [
  'draft',
  'validating',
  'valid',
  'invalid',
  'active',
  'degraded',
  'retired',
] as const;
export type MCardsMappingSetStatus =
  (typeof mCardsMappingSetStatuses)[number];

export const mCardsResourceTypes = [
  'distributor',
  'marketer',
  'distributor_card',
  'currency',
  'currency_provider',
  'gateway',
] as const;
export type MCardsResourceType = (typeof mCardsResourceTypes)[number];

export const providerResourceNamespaces = [
  'cards.distributor_card',
  'cards.cardholder_card',
  'cards.payment_account',
  'cards.card_transaction',
  'cards.payment_account_transaction',
  'cards.linked_bank_transaction',
  'payment.gateway',
  'payment.account',
] as const;
export type ProviderResourceNamespace =
  (typeof providerResourceNamespaces)[number];

export const manualProviderResourceTypes = [
  'distributor',
  'distributor_card',
  'currency',
] as const;
export type ManualProviderResourceType =
  (typeof manualProviderResourceTypes)[number];

export const providerWorkItemStatuses = [
  'requested',
  'in_progress',
  'blocked',
  'completed',
  'cancelled',
] as const;
export type ProviderWorkItemStatus =
  (typeof providerWorkItemStatuses)[number];

export const mappingValidationErrorCategories = [
  'configuration',
  'authentication',
  'authorization',
  'not_found',
  'relationship_mismatch',
  'provider_error',
  'timeout',
  'unavailable',
  'malformed_response',
  'unexpected',
] as const;
export type MappingValidationErrorCategory =
  (typeof mappingValidationErrorCategories)[number];

export const validationRunStatuses = [
  'pending',
  'running',
  'succeeded',
  'failed',
] as const;
export type ValidationRunStatus = (typeof validationRunStatuses)[number];

export const distributorLaunchStates = [
  'draft',
  'mapping_required',
  'validating',
  'ready',
  'live',
  'mapping_error',
  'suspended',
  'archived',
] as const;
export type DistributorLaunchState = (typeof distributorLaunchStates)[number];

export const readinessStatuses = ['unknown', 'ready', 'blocked'] as const;
export type ReadinessStatus = (typeof readinessStatuses)[number];

export const readinessCheckStatuses = ['passed', 'failed'] as const;
export type ReadinessCheckStatus = (typeof readinessCheckStatuses)[number];

export class MCardsIntegrationInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MCardsIntegrationInvariantError';
  }
}

export function normalizeMCardsBaseUrl(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new MCardsIntegrationInvariantError('mCards base URL is invalid');
  }
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    throw new MCardsIntegrationInvariantError(
      'mCards base URL must be an HTTPS origin without credentials, query, or fragment'
    );
  }
  if (url.pathname !== '/' && url.pathname !== '') {
    throw new MCardsIntegrationInvariantError(
      'mCards base URL must be an origin without a path'
    );
  }
  return url.origin;
}

export function normalizeCredentialReference(value: string): string {
  const reference = value.trim();
  if (!/^env:MCARDS_[A-Z0-9_]{1,120}$/.test(reference)) {
    throw new MCardsIntegrationInvariantError(
      'Credential reference must identify an MCARDS_* server environment variable'
    );
  }
  return reference;
}

export function assertMappingResourceSet(
  resources: readonly {
    resourceType: MCardsResourceType;
    externalId: string;
    isPrimary?: boolean;
  }[]
) {
  const distributors = resources.filter(
    ({ resourceType }) => resourceType === 'distributor'
  );
  const cards = resources.filter(
    ({ resourceType }) => resourceType === 'distributor_card'
  );
  const primaryCards = cards.filter(({ isPrimary }) => isPrimary);
  const singularTypes: readonly MCardsResourceType[] = [
    'distributor',
    'marketer',
    'currency_provider',
    'gateway',
  ];
  if (distributors.length !== 1) {
    throw new MCardsIntegrationInvariantError(
      'A mapping set requires exactly one mCards Distributor'
    );
  }
  if (cards.length === 0 || primaryCards.length !== 1) {
    throw new MCardsIntegrationInvariantError(
      'A mapping set requires at least one card and exactly one primary card'
    );
  }
  for (const resourceType of singularTypes) {
    if (
      resources.filter((resource) => resource.resourceType === resourceType)
        .length > 1
    ) {
      throw new MCardsIntegrationInvariantError(
        `A mapping set can contain at most one ${resourceType} resource`
      );
    }
  }
  if (
    resources.some(
      ({ isPrimary, resourceType }) =>
        isPrimary && resourceType !== 'distributor_card'
    )
  ) {
    throw new MCardsIntegrationInvariantError(
      'Only a distributor card can be primary'
    );
  }
  const identities = new Set(
    resources.map(({ resourceType, externalId }) =>
      `${resourceType}:${externalId.toLowerCase()}`
    )
  );
  if (identities.size !== resources.length) {
    throw new MCardsIntegrationInvariantError(
      'A mapping set cannot contain duplicate external resources'
    );
  }
}
