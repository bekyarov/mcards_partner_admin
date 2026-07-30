import { and, desc, eq, inArray } from 'drizzle-orm';
import type { Database, DatabaseTransaction } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import {
  configurationRoots,
  configurationVersions,
  publishedConfigurationProjections,
} from '@/modules/program-config/infrastructure/db/schema';
import {
  parseConfigurationDocument,
  type ConfigurationKind,
} from '@/modules/program-config/domain/configuration';
import {
  dataBindingTypes,
  type DataBinding,
  type DataBindingType,
  type SiteType,
} from '../domain/site-document';
import { sectionRegistry } from '../domain/registry';
import { sites } from '../infrastructure/db/schema';
import type {
  PublicBindingResolver,
} from './publication';
import {
  SiteInvariantError,
  sitePermissionFor,
} from './sites';

const implementedBindings = new Set<DataBindingType>([
  'card_product',
  'published_benefits',
]);

function referenceId(binding: DataBinding) {
  return binding.type === 'card_product'
    ? binding.configurationVersionId
    : binding.type === 'published_benefits'
      ? binding.programConfigurationVersionId
      : null;
}

function expectedKind(binding: DataBinding): ConfigurationKind | null {
  return binding.type === 'card_product'
    ? 'card_product'
    : binding.type === 'published_benefits'
      ? 'benefit_program'
      : null;
}

function publicSnapshot(
  kind: ConfigurationKind,
  schemaVersion: number,
  document: unknown,
  versionId: string
) {
  const parsed = parseConfigurationDocument(
    kind,
    schemaVersion,
    document
  ) as Record<string, unknown>;
  if (kind === 'card_product') {
    return {
      kind,
      sourceVersionId: versionId,
      name: parsed.name,
      description: parsed.description,
      termsUrl: parsed.termsUrl,
      networkLabel: parsed.networkLabel,
      providerStyling: parsed.providerStyling,
      presentation: parsed.presentation,
    };
  }
  if (kind === 'benefit_program') {
    return {
      kind,
      sourceVersionId: versionId,
      items: [
        {
          id: versionId,
          title: parsed.name,
          description: parsed.summary,
          rewardModel: parsed.rewardModel,
          eligibilitySummary: parsed.eligibilitySummary,
          termsUrl: parsed.termsUrl,
        },
      ],
    };
  }
  throw new SiteInvariantError(
    'The binding source cannot be published',
    'site_binding_source_invalid'
  );
}

async function resolveConfigurationBinding(
  transaction: DatabaseTransaction,
  input: {
    ownerOrganizationId: string;
    binding: DataBinding;
  }
) {
  const id = referenceId(input.binding);
  const kind = expectedKind(input.binding);
  if (!id || !kind) {
    throw new SiteInvariantError(
      `The ${input.binding.type} public binding adapter is unavailable`,
      'site_binding_adapter_unavailable'
    );
  }
  const rows = await transaction
    .select({
      id: configurationVersions.id,
      schemaVersion: configurationVersions.schemaVersion,
      document: configurationVersions.document,
      status: configurationVersions.status,
      kind: configurationRoots.kind,
      distributorOrganizationId:
        configurationRoots.distributorOrganizationId,
    })
    .from(configurationVersions)
    .innerJoin(
      configurationRoots,
      eq(configurationRoots.id, configurationVersions.rootId)
    )
    .where(
      and(
        eq(configurationVersions.id, id),
        eq(
          configurationRoots.distributorOrganizationId,
          input.ownerOrganizationId
        ),
        eq(configurationRoots.kind, kind),
        inArray(configurationVersions.status, [
          'published',
          'superseded',
        ])
      )
    )
    .limit(1);
  const row = rows[0];
  if (!row) {
    throw new SiteInvariantError(
      'The selected binding source is unavailable, unpublished, or outside this site owner',
      'site_binding_source_unavailable'
    );
  }
  return {
    behavior: 'snapshot' as const,
    snapshotValue: publicSnapshot(
      row.kind,
      row.schemaVersion,
      row.document,
      row.id
    ),
  };
}

export function createPublicSiteBindingResolver(): PublicBindingResolver {
  return {
    async resolve(transaction, input) {
      if (!implementedBindings.has(input.binding.type)) {
        throw new SiteInvariantError(
          `The ${input.binding.type} public binding adapter is unavailable`,
          'site_binding_adapter_unavailable'
        );
      }
      return resolveConfigurationBinding(transaction, {
        ownerOrganizationId: input.ownerOrganizationId,
        binding: input.binding,
      });
    },
    async resolveProgramPresentation(transaction, input) {
      if (input.siteType !== 'distributor') return undefined;
      const rows = await transaction
        .select({
          kind: configurationRoots.kind,
          versionId: configurationVersions.id,
          schemaVersion: configurationVersions.schemaVersion,
          document: configurationVersions.document,
        })
        .from(configurationRoots)
        .innerJoin(
          publishedConfigurationProjections,
          eq(
            publishedConfigurationProjections.rootId,
            configurationRoots.id
          )
        )
        .innerJoin(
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
              input.ownerOrganizationId
            ),
            inArray(configurationRoots.kind, [
              'brand',
              'card_product',
              'app_composition',
            ])
          )
        );
      const presentation: NonNullable<
        Awaited<
          ReturnType<
            NonNullable<PublicBindingResolver['resolveProgramPresentation']>
          >
        >
      > = {};
      for (const row of rows) {
        const entry = {
          sourceVersionId: row.versionId,
          document: parseConfigurationDocument(
            row.kind,
            row.schemaVersion,
            row.document
          ) as Record<string, unknown>,
        };
        if (row.kind === 'brand') presentation.brand = entry;
        if (row.kind === 'card_product') presentation.cardProduct = entry;
        if (row.kind === 'app_composition') {
          presentation.appComposition = entry;
        }
      }
      return Object.keys(presentation).length ? presentation : undefined;
    },
  };
}

export async function listSiteBindingSources(
  database: Database,
  input: {
    userId: string;
    ownerOrganizationId: string;
    siteType: SiteType;
    siteId: string;
    sectionType?: keyof typeof sectionRegistry;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.ownerOrganizationId,
      permissionKey: sitePermissionFor(input.siteType, 'read'),
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const siteRows = await transaction
        .select({ id: sites.id })
        .from(sites)
        .where(
          and(
            eq(sites.id, input.siteId),
            eq(sites.ownerOrganizationId, input.ownerOrganizationId),
            eq(sites.siteType, input.siteType)
          )
        )
        .limit(1);
      if (!siteRows[0]) {
        throw new SiteInvariantError(
          'The site was not found',
          'site_not_found'
        );
      }
      const allowedTypes = input.sectionType
        ? sectionRegistry[input.sectionType].supportedBindings
        : dataBindingTypes;
      const versionRows =
        input.siteType === 'distributor'
          ? await transaction
              .select({
                id: configurationVersions.id,
                version: configurationVersions.version,
                schemaVersion: configurationVersions.schemaVersion,
                contentHash: configurationVersions.contentHash,
                status: configurationVersions.status,
                kind: configurationRoots.kind,
                document: configurationVersions.document,
              })
              .from(configurationVersions)
              .innerJoin(
                configurationRoots,
                eq(
                  configurationRoots.id,
                  configurationVersions.rootId
                )
              )
              .where(
                and(
                  eq(
                    configurationRoots.distributorOrganizationId,
                    input.ownerOrganizationId
                  ),
                  inArray(configurationRoots.kind, [
                    'card_product',
                    'benefit_program',
                  ]),
                  inArray(configurationVersions.status, [
                    'published',
                    'superseded',
                  ])
                )
              )
              .orderBy(desc(configurationVersions.version))
          : [];
      return allowedTypes.map((type) => {
        const kind =
          type === 'card_product'
            ? 'card_product'
            : type === 'published_benefits'
              ? 'benefit_program'
              : null;
        const sources = kind
          ? versionRows
              .filter((row) => row.kind === kind)
              .map((row) => {
                const document = parseConfigurationDocument(
                  row.kind,
                  row.schemaVersion,
                  row.document
                ) as Record<string, unknown>;
                return {
                  id: row.id,
                  version: row.version,
                  contentHash: row.contentHash,
                  label:
                    typeof document.name === 'string'
                      ? document.name
                      : `${row.kind} v${row.version}`,
                  status: row.status,
                  freshness: 'immutable',
                };
              })
          : [];
        return {
          type,
          behavior: 'snapshot' as const,
          state: implementedBindings.has(type)
            ? sources.length > 0
              ? ('available' as const)
              : ('empty' as const)
            : ('unavailable' as const),
          sources,
          degradedBehaviors: [
            'hide_section',
            'show_message',
            'use_fallback',
          ] as const,
          unavailableReason: implementedBindings.has(type)
            ? sources.length > 0
              ? null
              : 'No compatible published source version exists'
            : 'The owning module has not exposed a public-safe versioned projection',
        };
      });
    }
  );
}
