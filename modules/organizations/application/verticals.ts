import {
  and,
  asc,
  desc,
  eq,
  inArray,
  max,
  ne,
  sql,
} from 'drizzle-orm';
import type {
  Database,
  DatabaseExecutor,
} from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { featureCatalog } from '@/modules/program-config/infrastructure/db/schema';
import { sitePresets } from '@/modules/sites/domain/presets';
import {
  canonicalSha256,
  claimIdempotencyKey,
  completeIdempotencyKey,
} from '@/platform/idempotency';
import {
  assertVerticalKey,
  parseVerticalDefinition,
  type ResolvedDistributorExperience,
  type VerticalDefinition,
  VerticalInvariantError,
} from '../domain/vertical';
import {
  distributorProfiles,
  organizations,
  verticalCatalog,
  verticalVersions,
} from '../infrastructure/db/schema';

export type VerticalOption = {
  key: string;
  versionId: string;
  version: number;
  label: string;
  description: string;
  iconKey: VerticalDefinition['presentation']['iconKey'];
};

type VerticalVersionRecord = {
  key: string;
  catalogStatus: 'active' | 'retired';
  versionId: string;
  version: number;
  schemaVersion: number;
  versionStatus: 'draft' | 'published' | 'superseded';
  definition: unknown;
};

function serializeVerticalOption(
  record: VerticalVersionRecord
): VerticalOption {
  const definition = parseVerticalDefinition(
    record.schemaVersion,
    record.definition
  );
  return {
    key: record.key,
    versionId: record.versionId,
    version: record.version,
    label: definition.presentation.label,
    description: definition.presentation.description,
    iconKey: definition.presentation.iconKey,
  };
}

async function activeVerticalRecords(database: DatabaseExecutor) {
  return database
    .select({
      key: verticalCatalog.key,
      catalogStatus: verticalCatalog.status,
      versionId: verticalVersions.id,
      version: verticalVersions.version,
      schemaVersion: verticalVersions.schemaVersion,
      versionStatus: verticalVersions.status,
      definition: verticalVersions.definition,
    })
    .from(verticalCatalog)
    .innerJoin(
      verticalVersions,
      eq(verticalVersions.id, verticalCatalog.currentPublishedVersionId)
    )
    .where(
      and(
        eq(verticalCatalog.status, 'active'),
        eq(verticalVersions.status, 'published')
      )
    )
    .orderBy(asc(verticalCatalog.key));
}

export async function listAvailableVerticals(
  database: Database,
  input: {
    userId: string;
    selectedOrganizationId: string;
    selectedOrganizationType: 'partner' | 'distributor';
    requestId: string;
  }
): Promise<VerticalOption[]> {
  const permissionKey =
    input.selectedOrganizationType === 'partner'
      ? 'partner.distributors.read'
      : 'distributor.organization.read';
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.selectedOrganizationId,
      permissionKey,
      requestId: input.requestId,
    },
    async ({ transaction }) =>
      (await activeVerticalRecords(transaction)).map(serializeVerticalOption)
  );
}

export async function findPublishedVerticalAssignment(
  database: DatabaseExecutor,
  input: {
    verticalKey: string;
    verticalVersionId?: string | null;
    requireActiveCatalog?: boolean;
  }
) {
  const rows = await database
    .select({
      key: verticalCatalog.key,
      catalogStatus: verticalCatalog.status,
      versionId: verticalVersions.id,
      version: verticalVersions.version,
      schemaVersion: verticalVersions.schemaVersion,
      versionStatus: verticalVersions.status,
      definition: verticalVersions.definition,
    })
    .from(verticalCatalog)
    .innerJoin(
      verticalVersions,
      and(
        eq(verticalVersions.verticalKey, verticalCatalog.key),
        input.verticalVersionId
          ? eq(verticalVersions.id, input.verticalVersionId)
          : eq(verticalVersions.id, verticalCatalog.currentPublishedVersionId)
      )
    )
    .where(eq(verticalCatalog.key, input.verticalKey))
    .limit(1);
  const row = rows[0];
  if (
    !row ||
    row.versionStatus !== 'published' ||
    (input.requireActiveCatalog !== false && row.catalogStatus !== 'active')
  ) {
    throw new VerticalInvariantError(
      'The selected vertical does not have an assignable published version',
      'vertical_not_assignable'
    );
  }
  return {
    ...row,
    definition: parseVerticalDefinition(row.schemaVersion, row.definition),
  };
}

export async function loadAssignedVertical(
  database: DatabaseExecutor,
  distributorOrganizationId: string
): Promise<ResolvedDistributorExperience> {
  const rows = await database
    .select({
      organizationType: organizations.type,
      verticalKey: distributorProfiles.verticalKey,
      versionId: verticalVersions.id,
      version: verticalVersions.version,
      schemaVersion: verticalVersions.schemaVersion,
      versionStatus: verticalVersions.status,
      definition: verticalVersions.definition,
    })
    .from(organizations)
    .innerJoin(
      distributorProfiles,
      eq(distributorProfiles.organizationId, organizations.id)
    )
    .innerJoin(
      verticalVersions,
      eq(verticalVersions.id, distributorProfiles.verticalVersionId)
    )
    .where(eq(organizations.id, distributorOrganizationId))
    .limit(1);
  const row = rows[0];
  if (
    !row ||
    row.organizationType !== 'distributor' ||
    !['published', 'superseded'].includes(row.versionStatus)
  ) {
    throw new VerticalInvariantError(
      'The Distributor does not have a renderable vertical assignment',
      'vertical_assignment_required'
    );
  }
  const definition = parseVerticalDefinition(
    row.schemaVersion,
    row.definition
  );
  return {
    vertical: {
      key: row.verticalKey,
      versionId: row.versionId,
      version: row.version,
      label: definition.presentation.label,
      description: definition.presentation.description,
      iconKey: definition.presentation.iconKey,
    },
    terminology: definition.terminology,
    navigationLabels: definition.navigationLabels,
    experienceProfiles: definition.experienceProfiles,
    recommendations: definition.recommendations,
  };
}

export async function resolveDistributorExperience(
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
      permissionKey: 'distributor.organization.read',
      requestId: input.requestId,
    },
    async ({ transaction }) =>
      loadAssignedVertical(transaction, input.distributorOrganizationId)
  );
}

export type PlatformVerticalVersion = {
  id: string;
  version: number;
  schemaVersion: number;
  status: 'draft' | 'published' | 'superseded';
  definition: VerticalDefinition;
  contentHash: string;
  assignedDistributorCount: number;
  createdAt: string;
  publishedAt: string | null;
};

export type PlatformVertical = {
  key: string;
  status: 'active' | 'retired';
  currentPublishedVersionId: string | null;
  assignedDistributorCount: number;
  versions: PlatformVerticalVersion[];
};

export async function loadPlatformVerticalManagement(
  database: Database,
  input: { userId: string; requestId: string }
): Promise<{ verticals: PlatformVertical[] }> {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.verticals.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const [catalogRows, versionRows, assignmentRows] = await Promise.all([
        transaction
          .select()
          .from(verticalCatalog)
          .orderBy(asc(verticalCatalog.key)),
        transaction
          .select()
          .from(verticalVersions)
          .orderBy(asc(verticalVersions.verticalKey), desc(verticalVersions.version)),
        transaction
          .select({
            verticalKey: distributorProfiles.verticalKey,
            versionId: distributorProfiles.verticalVersionId,
            count: sql<number>`count(*)::integer`,
          })
          .from(distributorProfiles)
          .innerJoin(
            organizations,
            eq(organizations.id, distributorProfiles.organizationId)
          )
          .groupBy(
            distributorProfiles.verticalKey,
            distributorProfiles.verticalVersionId
          ),
      ]);
      const assignmentCount = (verticalKey: string, versionId?: string) =>
        assignmentRows
          .filter(
            (row) =>
              row.verticalKey === verticalKey &&
              (!versionId || row.versionId === versionId)
          )
          .reduce((total, row) => total + Number(row.count), 0);
      return {
        verticals: catalogRows.map((catalog) => ({
          key: catalog.key,
          status: catalog.status,
          currentPublishedVersionId: catalog.currentPublishedVersionId,
          assignedDistributorCount: assignmentCount(catalog.key),
          versions: versionRows
            .filter(({ verticalKey }) => verticalKey === catalog.key)
            .map((version) => ({
              id: version.id,
              version: version.version,
              schemaVersion: version.schemaVersion,
              status: version.status,
              definition: parseVerticalDefinition(
                version.schemaVersion,
                version.definition
              ),
              contentHash: version.contentHash,
              assignedDistributorCount: assignmentCount(
                catalog.key,
                version.id
              ),
              createdAt: version.createdAt.toISOString(),
              publishedAt: version.publishedAt?.toISOString() ?? null,
            })),
        })),
      };
    }
  );
}

async function validateDefinitionReferences(
  database: DatabaseExecutor,
  definition: VerticalDefinition
) {
  if (definition.recommendations.featureKeys.length) {
    const rows = await database
      .select({ key: featureCatalog.key })
      .from(featureCatalog)
      .where(
        inArray(
          featureCatalog.key,
          definition.recommendations.featureKeys
        )
      );
    const found = new Set(rows.map(({ key }) => key));
    const missing = definition.recommendations.featureKeys.filter(
      (key) => !found.has(key)
    );
    if (missing.length) {
      throw new VerticalInvariantError(
        `Unknown recommended feature keys: ${missing.join(', ')}`,
        'vertical_feature_reference_invalid'
      );
    }
  }
  const sitePreset = definition.recommendations.sitePreset;
  if (sitePreset) {
    const preset = sitePresets[sitePreset.key as keyof typeof sitePresets];
    if (
      !preset ||
      preset.siteType !== 'distributor' ||
      preset.version !== sitePreset.version
    ) {
      throw new VerticalInvariantError(
        'The recommended Distributor site preset is unsupported',
        'vertical_site_preset_reference_invalid'
      );
    }
  }
  if (definition.recommendations.configurationTemplateKey) {
    throw new VerticalInvariantError(
      'Configuration templates are not registered yet',
      'vertical_configuration_template_reference_invalid'
    );
  }
}

export async function createVerticalDraft(
  database: Database,
  input: {
    userId: string;
    key: string;
    definition: unknown;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const key = assertVerticalKey(input.key.trim());
  const definition = parseVerticalDefinition(1, input.definition);
  const contentHash = await canonicalSha256(definition);
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.verticals.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'vertical.draft.create',
        key: input.idempotencyKey,
        request: { key, definition },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        if (!claim.resourceId) {
          throw new VerticalInvariantError('Vertical draft replay is incomplete');
        }
        const replayed = await transaction
          .select({ version: verticalVersions.version })
          .from(verticalVersions)
          .where(eq(verticalVersions.id, claim.resourceId))
          .limit(1);
        if (!replayed[0]) {
          throw new VerticalInvariantError('Vertical draft replay is missing');
        }
        return {
          key,
          versionId: claim.resourceId,
          version: replayed[0].version,
          status: 'draft' as const,
        };
      }
      const currentCatalog = await transaction
        .select({ key: verticalCatalog.key })
        .from(verticalCatalog)
        .where(eq(verticalCatalog.key, key))
        .limit(1)
        .for('update');
      if (!currentCatalog[0]) {
        await transaction.insert(verticalCatalog).values({
          key,
          status: 'active',
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        });
      }
      const existingDraft = await transaction
        .select({ id: verticalVersions.id })
        .from(verticalVersions)
        .where(
          and(
            eq(verticalVersions.verticalKey, key),
            eq(verticalVersions.status, 'draft')
          )
        )
        .limit(1);
      if (existingDraft[0]) {
        throw new VerticalInvariantError(
          'Publish or discard the current draft before creating another',
          'vertical_draft_exists'
        );
      }
      const latest = await transaction
        .select({ version: max(verticalVersions.version) })
        .from(verticalVersions)
        .where(eq(verticalVersions.verticalKey, key));
      const version = (latest[0]?.version ?? 0) + 1;
      const created = await transaction
        .insert(verticalVersions)
        .values({
          verticalKey: key,
          version,
          schemaVersion: 1,
          status: 'draft',
          definition,
          contentHash,
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        })
        .returning({ id: verticalVersions.id });
      const versionId = created[0]!.id;
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        targetType: 'vertical_version',
        targetId: versionId,
        action: 'vertical.draft_created',
        requestId: input.requestId,
        afterMetadata: { key, version, contentHash },
      });
      const response = { key, versionId, version, status: 'draft' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'vertical_version',
        resourceId: versionId,
      });
      return response;
    }
  );
}

export async function updateVerticalDraft(
  database: Database,
  input: {
    userId: string;
    key: string;
    versionId: string;
    definition: unknown;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const key = assertVerticalKey(input.key.trim());
  const definition = parseVerticalDefinition(1, input.definition);
  const contentHash = await canonicalSha256(definition);
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.verticals.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'vertical.draft.update',
        key: input.idempotencyKey,
        request: {
          key,
          versionId: input.versionId,
          definition,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        return {
          key,
          versionId: input.versionId,
          status: 'draft' as const,
        };
      }
      const existing = await transaction
        .select({
          id: verticalVersions.id,
          definition: verticalVersions.definition,
          contentHash: verticalVersions.contentHash,
        })
        .from(verticalVersions)
        .where(
          and(
            eq(verticalVersions.id, input.versionId),
            eq(verticalVersions.verticalKey, key),
            eq(verticalVersions.status, 'draft')
          )
        )
        .limit(1)
        .for('update');
      if (!existing[0]) {
        throw new VerticalInvariantError(
          'Only a draft vertical version can be edited',
          'vertical_version_not_editable'
        );
      }
      await transaction
        .update(verticalVersions)
        .set({
          definition,
          contentHash,
          updatedAt: new Date(),
          updatedByUserId: input.userId,
        })
        .where(eq(verticalVersions.id, input.versionId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        targetType: 'vertical_version',
        targetId: input.versionId,
        action: 'vertical.draft_updated',
        requestId: input.requestId,
        beforeMetadata: { contentHash: existing[0].contentHash },
        afterMetadata: { key, contentHash },
      });
      const response = {
        key,
        versionId: input.versionId,
        status: 'draft' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'vertical_version',
        resourceId: input.versionId,
      });
      return response;
    }
  );
}

export async function publishVerticalVersion(
  database: Database,
  input: {
    userId: string;
    key: string;
    versionId: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.verticals.publish',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'vertical.version.publish',
        key: input.idempotencyKey,
        request: { key: input.key, versionId: input.versionId },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        return {
          key: input.key,
          versionId: input.versionId,
          status: 'published' as const,
        };
      }
      const rows = await transaction
        .select()
        .from(verticalVersions)
        .where(
          and(
            eq(verticalVersions.id, input.versionId),
            eq(verticalVersions.verticalKey, input.key)
          )
        )
        .limit(1)
        .for('update');
      const version = rows[0];
      if (!version || version.status !== 'draft') {
        throw new VerticalInvariantError(
          'Only a draft vertical version can be published',
          'vertical_version_not_publishable'
        );
      }
      const definition = parseVerticalDefinition(
        version.schemaVersion,
        version.definition
      );
      await validateDefinitionReferences(transaction, definition);
      const now = new Date();
      await transaction
        .update(verticalVersions)
        .set({ status: 'superseded', updatedAt: now, updatedByUserId: input.userId })
        .where(
          and(
            eq(verticalVersions.verticalKey, input.key),
            eq(verticalVersions.status, 'published'),
            ne(verticalVersions.id, input.versionId)
          )
        );
      await transaction
        .update(verticalVersions)
        .set({
          status: 'published',
          publishedAt: now,
          publishedByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(verticalVersions.id, input.versionId));
      await transaction
        .update(verticalCatalog)
        .set({
          status: 'active',
          retiredAt: null,
          currentPublishedVersionId: input.versionId,
          updatedAt: now,
          updatedByUserId: input.userId,
        })
        .where(eq(verticalCatalog.key, input.key));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        targetType: 'vertical_version',
        targetId: input.versionId,
        action: 'vertical.version_published',
        requestId: input.requestId,
        afterMetadata: {
          key: input.key,
          version: version.version,
          contentHash: version.contentHash,
        },
      });
      const response = {
        key: input.key,
        versionId: input.versionId,
        version: version.version,
        status: 'published' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'vertical_version',
        resourceId: input.versionId,
      });
      return response;
    }
  );
}

export async function retireVertical(
  database: Database,
  input: {
    userId: string;
    key: string;
    reason: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const key = assertVerticalKey(input.key.trim());
  const reason = input.reason.trim();
  if (!reason || reason.length > 1_000) {
    throw new VerticalInvariantError(
      'A bounded reason is required to retire a vertical',
      'vertical_retirement_reason_required'
    );
  }
  if (key === 'general') {
    throw new VerticalInvariantError(
      'The general fallback vertical cannot be retired',
      'vertical_general_retirement_forbidden'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.verticals.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'vertical.retire',
        key: input.idempotencyKey,
        request: { key, reason },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        return { key, status: 'retired' as const };
      }
      const catalog = await transaction
        .select({ status: verticalCatalog.status })
        .from(verticalCatalog)
        .where(eq(verticalCatalog.key, key))
        .limit(1)
        .for('update');
      if (!catalog[0]) {
        throw new VerticalInvariantError(
          'Vertical not found',
          'vertical_not_found'
        );
      }
      const retiredAt = new Date();
      await transaction
        .update(verticalCatalog)
        .set({
          status: 'retired',
          retiredAt,
          updatedAt: retiredAt,
          updatedByUserId: input.userId,
        })
        .where(eq(verticalCatalog.key, key));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        targetType: 'vertical',
        targetId: key,
        action: 'vertical.retired',
        requestId: input.requestId,
        beforeMetadata: { status: catalog[0].status },
        afterMetadata: { status: 'retired', reason },
      });
      const response = { key, status: 'retired' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'vertical',
        resourceId: key,
      });
      return response;
    }
  );
}

export async function rolloutVerticalVersion(
  database: Database,
  input: {
    userId: string;
    key: string;
    versionId: string;
    reason: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const key = assertVerticalKey(input.key.trim());
  const reason = input.reason.trim();
  if (!reason || reason.length > 1_000) {
    throw new VerticalInvariantError(
      'A bounded reason is required to roll out a vertical version',
      'vertical_rollout_reason_required'
    );
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.verticals.rollout',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'vertical.version.rollout',
        key: input.idempotencyKey,
        request: { key, versionId: input.versionId, reason },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        return {
          key,
          versionId: input.versionId,
          updatedDistributorCount: Number(
            (claim.responseEnvelope as {
              updatedDistributorCount?: number;
            } | null)?.updatedDistributorCount ?? 0
          ),
        };
      }
      const target = await transaction
        .select({
          id: verticalVersions.id,
          status: verticalVersions.status,
          version: verticalVersions.version,
        })
        .from(verticalVersions)
        .innerJoin(
          verticalCatalog,
          and(
            eq(verticalCatalog.key, verticalVersions.verticalKey),
            eq(
              verticalCatalog.currentPublishedVersionId,
              verticalVersions.id
            ),
            eq(verticalCatalog.status, 'active')
          )
        )
        .where(
          and(
            eq(verticalVersions.id, input.versionId),
            eq(verticalVersions.verticalKey, key),
            eq(verticalVersions.status, 'published')
          )
        )
        .limit(1)
        .for('update');
      if (!target[0]) {
        throw new VerticalInvariantError(
          'Only the current published version can be rolled out',
          'vertical_version_not_rollout_target'
        );
      }
      const beforeDistribution = await transaction
        .select({
          versionId: distributorProfiles.verticalVersionId,
          count: sql<number>`count(*)::integer`,
        })
        .from(distributorProfiles)
        .where(eq(distributorProfiles.verticalKey, key))
        .groupBy(distributorProfiles.verticalVersionId);
      const updated = await transaction
        .update(distributorProfiles)
        .set({
          verticalVersionId: input.versionId,
          updatedAt: new Date(),
          updatedByUserId: input.userId,
        })
        .where(
          and(
            eq(distributorProfiles.verticalKey, key),
            ne(distributorProfiles.verticalVersionId, input.versionId)
          )
        )
        .returning({ organizationId: distributorProfiles.organizationId });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        targetType: 'vertical_version',
        targetId: input.versionId,
        action: 'vertical.version_rolled_out',
        requestId: input.requestId,
        beforeMetadata: {
          assignments: beforeDistribution.map((row) => ({
            versionId: row.versionId,
            count: Number(row.count),
          })),
        },
        afterMetadata: {
          key,
          version: target[0].version,
          reason,
          updatedDistributorCount: updated.length,
        },
      });
      const response = {
        key,
        versionId: input.versionId,
        updatedDistributorCount: updated.length,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'vertical_version',
        resourceId: input.versionId,
      });
      return response;
    }
  );
}

export async function changeDistributorVertical(
  database: Database,
  input: {
    userId: string;
    distributorOrganizationId: string;
    verticalKey: string;
    verticalVersionId?: string | null;
    reason: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const reason = input.reason.trim();
  if (!reason || reason.length > 1_000) {
    throw new VerticalInvariantError(
      'A bounded reason is required to change vertical',
      'vertical_change_reason_required'
    );
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.distributorOrganizationId,
      permissionKey: 'distributor.organization.update',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'distributor') {
        throw new VerticalInvariantError('Distributor organization required');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.distributorOrganizationId,
        operation: 'distributor.vertical.change',
        key: input.idempotencyKey,
        request: {
          verticalKey: input.verticalKey,
          verticalVersionId: input.verticalVersionId ?? null,
          reason,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1_000),
      });
      if (claim.kind === 'replay') {
        return {
          distributorOrganizationId: input.distributorOrganizationId,
          verticalKey: input.verticalKey,
          verticalVersionId: claim.resourceId ?? input.verticalVersionId ?? '',
          status: 'updated' as const,
        };
      }
      const target = await findPublishedVerticalAssignment(transaction, {
        verticalKey: input.verticalKey,
        verticalVersionId: input.verticalVersionId,
      });
      const before = await transaction
        .select({
          verticalKey: distributorProfiles.verticalKey,
          verticalVersionId: distributorProfiles.verticalVersionId,
        })
        .from(distributorProfiles)
        .where(
          eq(
            distributorProfiles.organizationId,
            input.distributorOrganizationId
          )
        )
        .limit(1)
        .for('update');
      if (!before[0]) {
        throw new VerticalInvariantError('Distributor profile not found');
      }
      await transaction
        .update(distributorProfiles)
        .set({
          verticalKey: target.key,
          verticalVersionId: target.versionId,
          updatedAt: new Date(),
          updatedByUserId: input.userId,
        })
        .where(
          eq(
            distributorProfiles.organizationId,
            input.distributorOrganizationId
          )
        );
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.distributorOrganizationId,
        targetType: 'organization',
        targetId: input.distributorOrganizationId,
        action: 'distributor.vertical_changed',
        requestId: input.requestId,
        beforeMetadata: before[0],
        afterMetadata: {
          verticalKey: target.key,
          verticalVersionId: target.versionId,
          reason,
          defaultsApplied: false,
        },
      });
      const response = {
        distributorOrganizationId: input.distributorOrganizationId,
        verticalKey: target.key,
        verticalVersionId: target.versionId,
        status: 'updated' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'vertical_version',
        resourceId: target.versionId,
      });
      return response;
    }
  );
}
