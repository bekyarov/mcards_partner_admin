import { and, asc, inArray, isNull } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  featureCatalogPurposes,
  type FeatureCatalogItem,
  type FeatureCatalogPurpose,
  type FeatureSurface,
} from '../domain/feature-catalog';
import { featureCatalog } from '../infrastructure/db/schema';

export class FeatureCatalogInvariantError extends Error {
  constructor(message = 'Feature catalog request is invalid') {
    super(message);
    this.name = 'FeatureCatalogInvariantError';
  }
}

const purposePolicy = {
  agency_provisioning: {
    organizationType: 'partner',
    permissionKey: 'partner.distributors.read',
    surfaces: ['operational_module', 'cardholder_app'],
  },
  agency_features: {
    organizationType: 'partner',
    permissionKey: 'partner.distributors.read',
    surfaces: ['cardholder_app'],
  },
  distributor_marketplace: {
    organizationType: 'distributor',
    permissionKey: 'distributor.configuration.read',
    surfaces: ['cardholder_app'],
  },
} as const satisfies Record<
  FeatureCatalogPurpose,
  {
    organizationType: 'partner' | 'distributor';
    permissionKey:
      | 'partner.distributors.read'
      | 'distributor.configuration.read';
    surfaces: readonly FeatureSurface[];
  }
>;

export function isFeatureCatalogPurpose(
  value: string | null
): value is FeatureCatalogPurpose {
  return featureCatalogPurposes.includes(value as FeatureCatalogPurpose);
}

/**
 * Returns only platform-owned catalog metadata. Provider UUIDs and raw
 * provider metadata remain internal and are joined into purpose-specific
 * projections after authorization.
 */
export async function loadFeatureCatalog(
  database: Database,
  input: {
    userId: string;
    selectedOrganizationId: string;
    purpose: FeatureCatalogPurpose;
    requestId: string;
  }
) {
  const policy = purposePolicy[input.purpose];
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.selectedOrganizationId,
      permissionKey: policy.permissionKey,
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== policy.organizationType) {
        throw new FeatureCatalogInvariantError(
          `${policy.organizationType} workspace required`
        );
      }
      const rows = await transaction
        .select({
          key: featureCatalog.key,
          name: featureCatalog.name,
          description: featureCatalog.description,
          category: featureCatalog.category,
          surface: featureCatalog.surface,
          required: featureCatalog.required,
          presentation: featureCatalog.presentation,
          availability: featureCatalog.availability,
          configurationSchemaVersion:
            featureCatalog.configurationSchemaVersion,
        })
        .from(featureCatalog)
        .where(
          and(
            inArray(featureCatalog.surface, [...policy.surfaces]),
            inArray(featureCatalog.availability, ['available', 'restricted']),
            isNull(featureCatalog.archivedAt)
          )
        )
        .orderBy(
          asc(featureCatalog.surface),
          asc(featureCatalog.category),
          asc(featureCatalog.name),
          asc(featureCatalog.key)
        );
      return {
        purpose: input.purpose,
        items: rows as FeatureCatalogItem[],
      };
    }
  );
}
