import { and, asc, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { organizationRelationships } from '@/modules/organizations/infrastructure/db/schema';
import {
  normalizeAppCompositionDocument,
  type AppCompositionV2,
} from '../domain/configuration';
import {
  agencyFeaturePolicies,
  configurationDrafts,
  configurationRoots,
  configurationVersions,
  effectiveEntitlements,
  featureCatalog,
  publishedConfigurationProjections,
} from '../infrastructure/db/schema';
import { saveConfigurationDraft } from './configuration';

export type MarketplaceAppState =
  | 'locked'
  | 'hidden'
  | 'available'
  | 'preinstalled';

export async function loadDistributorAppMarketplace(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.configuration.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new Error('Distributor workspace required');
      }
      const permissionKeys = new Set(
        [context.directAccess, context.inheritedAccess, context.platformAccess]
          .flatMap((grant) => (grant ? grant.permissionKeys : []))
      );
      const governance = await transaction
        .select({
          partnerOrganizationId:
            organizationRelationships.parentOrganizationId,
        })
        .from(organizationRelationships)
        .where(
          and(
            eq(
              organizationRelationships.childOrganizationId,
              input.distributorOrganizationId
            ),
            eq(organizationRelationships.type, 'governs'),
            eq(organizationRelationships.status, 'active'),
            lte(organizationRelationships.validFrom, sql`current_timestamp`),
            or(
              isNull(organizationRelationships.validUntil),
              gt(organizationRelationships.validUntil, sql`current_timestamp`)
            )
          )
        )
        .limit(1);
      if (!governance[0]) throw new Error('Active Agency governance required');
      const configurationRows = await transaction
        .select({
          rootId: configurationRoots.id,
          draftRevision: configurationDrafts.revision,
          draftSchemaVersion: configurationDrafts.schemaVersion,
          draftDocument: configurationDrafts.document,
          draftContentHash: configurationDrafts.contentHash,
          publishedSchemaVersion: configurationVersions.schemaVersion,
          publishedDocument: configurationVersions.document,
          publishedContentHash: configurationVersions.contentHash,
          publishedVersionId: publishedConfigurationProjections.versionId,
          publishedAt: publishedConfigurationProjections.publishedAt,
        })
        .from(configurationRoots)
        .leftJoin(
          configurationDrafts,
          eq(configurationDrafts.rootId, configurationRoots.id)
        )
        .leftJoin(
          publishedConfigurationProjections,
          eq(publishedConfigurationProjections.rootId, configurationRoots.id)
        )
        .leftJoin(
          configurationVersions,
          eq(
            configurationVersions.id,
            publishedConfigurationProjections.versionId
          )
        )
        .where(
          and(
            eq(
              configurationRoots.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(configurationRoots.kind, 'app_composition')
          )
        )
        .limit(1);
      const configuration = configurationRows[0];
      const document: AppCompositionV2 = configuration?.draftDocument
        ? normalizeAppCompositionDocument(
            configuration.draftSchemaVersion!,
            configuration.draftDocument
          )
        : configuration?.publishedDocument
          ? normalizeAppCompositionDocument(
              configuration.publishedSchemaVersion!,
              configuration.publishedDocument
            )
          : { homeTitle: 'Welcome', modules: [] };
      const configured = new Map(document.modules.map((item) => [item.key, item]));
      const catalog = await transaction
        .select({
          key: featureCatalog.key,
          name: featureCatalog.name,
          description: featureCatalog.description,
          category: featureCatalog.category,
          required: featureCatalog.required,
          presentation: featureCatalog.presentation,
          availability: featureCatalog.availability,
          policyAllowed: agencyFeaturePolicies.allowed,
          policyRevision: agencyFeaturePolicies.revision,
          effectiveStatus: effectiveEntitlements.status,
        })
        .from(featureCatalog)
        .leftJoin(
          agencyFeaturePolicies,
          and(
            eq(agencyFeaturePolicies.featureKey, featureCatalog.key),
            eq(
              agencyFeaturePolicies.distributorOrganizationId,
              input.distributorOrganizationId
            ),
            eq(
              agencyFeaturePolicies.partnerOrganizationId,
              governance[0].partnerOrganizationId
            )
          )
        )
        .leftJoin(
          effectiveEntitlements,
          and(
            eq(effectiveEntitlements.featureKey, featureCatalog.key),
            eq(
              effectiveEntitlements.subjectOrganizationId,
              input.distributorOrganizationId
            )
          )
        )
        .where(
          and(
            eq(featureCatalog.surface, 'cardholder_app'),
            isNull(featureCatalog.archivedAt)
          )
        )
        .orderBy(
          asc(featureCatalog.category),
          asc(featureCatalog.name),
          asc(featureCatalog.key)
        );
      const apps = catalog.map((item) => {
        const configuredModule = configured.get(item.key);
        const allowed =
          item.required ||
          item.policyAllowed === true ||
          (item.policyAllowed === null && item.effectiveStatus === 'entitled');
        const state: MarketplaceAppState = !allowed
          ? 'locked'
          : configuredModule?.installState ?? 'hidden';
        return {
          key: item.key,
          name: item.name,
          description: item.description,
          category: item.category,
          required: item.required,
          presentation: item.presentation,
          catalogAvailability: item.availability,
          agencyAllowed: allowed,
          agencyPolicyRevision: item.policyRevision ?? 0,
          state,
          order: configuredModule?.order ?? null,
        };
      });
      return {
        distributorOrganizationId: input.distributorOrganizationId,
        configuration: {
          rootId: configuration?.rootId ?? null,
          revision: configuration?.draftRevision ?? 0,
          schemaVersion: 2,
          homeTitle: document.homeTitle,
          supportUrl: document.supportUrl ?? null,
          isDirty:
            configuration?.draftContentHash !==
            configuration?.publishedContentHash,
          publishedVersionId: configuration?.publishedVersionId ?? null,
          publishedAt: configuration?.publishedAt?.toISOString() ?? null,
        },
        summary: {
          allowed: apps.filter(({ agencyAllowed }) => agencyAllowed).length,
          hidden: apps.filter(({ state }) => state === 'hidden').length,
          available: apps.filter(({ state }) => state === 'available').length,
          preinstalled: apps.filter(({ state }) => state === 'preinstalled').length,
          locked: apps.filter(({ state }) => state === 'locked').length,
        },
        apps,
        permissions: {
          canWrite: permissionKeys.has('distributor.configuration.write'),
          canPublish: permissionKeys.has('distributor.configuration.publish'),
        },
      };
    }
  );
}

export async function saveDistributorAppMarketplace(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    expectedRevision: number;
    homeTitle: string;
    supportUrl?: string;
    modules: AppCompositionV2['modules'];
    requestId: string;
  }
) {
  return saveConfigurationDraft(database, {
    userId: input.userId,
    distributorOrganizationId: input.distributorOrganizationId,
    kind: 'app_composition',
    schemaVersion: 2,
    expectedRevision: input.expectedRevision,
    document: {
      homeTitle: input.homeTitle,
      ...(input.supportUrl ? { supportUrl: input.supportUrl } : {}),
      modules: input.modules,
    },
    requestId: input.requestId,
  });
}

export type DistributorAppMarketplaceModel = Awaited<
  ReturnType<typeof loadDistributorAppMarketplace>
>;
