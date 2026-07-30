import { and, eq, gt, isNull, lte, ne, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import {
  distributorLaunches,
  mCardsMappingSets,
} from '@/modules/integrations-mcards/infrastructure/db/schema';
import { provisionOwnerInvitation } from '@/modules/identity-access/application/invitations/provision-owner-invitation';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import { getInvitationTokenService } from '@/platform/security/invitation-token-config';
import type { OrganizationStatus, OrganizationType } from '../domain/organization';
import {
  canTransitionOrganizationStatus,
  isValidIanaTimeZone,
  OrganizationInvariantError,
} from '../domain/organization';
import { parseVerticalDefinition } from '../domain/vertical';
import {
  distributorProfiles,
  organizationRelationships,
  organizations,
  partnerProfiles,
  verticalVersions,
} from '../infrastructure/db/schema';
import { findPublishedVerticalAssignment } from './verticals';

export type GovernedDistributor = {
  id: string;
  name: string;
  status: OrganizationStatus;
  timeZone: string;
  defaultCurrency: string;
  verticalKey: string;
  verticalVersionId: string;
  vertical: string;
  relationshipId: string;
  governedSince: string;
};

function normalizeOrganizationSlug(value: string) {
  return value
    .trim()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 100);
}

export type PartnerOrganizationManagementModel = {
  partner: { id: string; name: string };
  distributors: GovernedDistributor[];
  permissions: {
    canProvision: boolean;
    canUpdate: boolean;
    canSuspend: boolean;
  };
};

export type OrganizationSettingsModel = {
  id: string;
  type: OrganizationType;
  name: string;
  slug: string | null;
  status: OrganizationStatus;
  timeZone: string;
  defaultCurrency: string;
  legalName: string | null;
  supportEmail: string | null;
  billingEmail: string | null;
  verticalKey: string | null;
  verticalVersionId: string | null;
  verticalVersion: number | null;
  vertical: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  websiteUrl: string | null;
  brandColor: string | null;
  canUpdate: boolean;
};

export async function loadPlatformOrganizations(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    { ...input, permissionKey: 'platform.organizations.read' },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          id: organizations.id,
          type: organizations.type,
          name: organizations.name,
          slug: organizations.slug,
          status: organizations.status,
          timeZone: organizations.timeZone,
          defaultCurrency: organizations.defaultCurrency,
          createdAt: organizations.createdAt,
        })
        .from(organizations)
        .orderBy(organizations.name);
      return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
    }
  );
}

export async function archiveOrganizationAsPlatform(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.organizations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'organization.archive',
        key: input.idempotencyKey,
        request: { organizationId: input.organizationId },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') throw new OrganizationInvariantError('Archive is incomplete');
        return { organizationId: input.organizationId, status: 'archived' as const };
      }
      const currentRows = await transaction
        .select({ type: organizations.type, status: organizations.status })
        .from(organizations)
        .where(eq(organizations.id, input.organizationId))
        .limit(1)
        .for('update');
      const current = currentRows[0];
      if (!current) throw new OrganizationInvariantError('Organization not found');
      if (current.status === 'archived') throw new OrganizationInvariantError('Organization is already archived');
      const now = new Date();
      if (current.type === 'partner') {
        const activeChildren = await transaction
          .select({ id: organizationRelationships.id })
          .from(organizationRelationships)
          .innerJoin(organizations, eq(organizations.id, organizationRelationships.childOrganizationId))
          .where(and(
            eq(organizationRelationships.parentOrganizationId, input.organizationId),
            eq(organizationRelationships.status, 'active'),
            ne(organizations.status, 'archived')
          ))
          .limit(1);
        if (activeChildren[0]) {
          throw new OrganizationInvariantError('Archive or reassign governed Distributors first');
        }
      } else {
        await transaction
          .update(mCardsMappingSets)
          .set({ status: 'retired', retiredAt: now, retiredByUserId: input.userId, updatedAt: now, updatedByUserId: input.userId })
          .where(and(eq(mCardsMappingSets.distributorOrganizationId, input.organizationId), ne(mCardsMappingSets.status, 'retired')));
        await transaction
          .update(distributorLaunches)
          .set({ state: 'archived', archivedAt: now, archivedByUserId: input.userId, activeMappingSetId: null, updatedAt: now, updatedByUserId: input.userId })
          .where(eq(distributorLaunches.distributorOrganizationId, input.organizationId));
        await transaction
          .update(organizationRelationships)
          .set({ status: 'ended', validUntil: now, endedAt: now, updatedAt: now, updatedByUserId: input.userId })
          .where(and(eq(organizationRelationships.childOrganizationId, input.organizationId), eq(organizationRelationships.status, 'active')));
      }
      await transaction
        .update(organizations)
        .set({ status: 'archived', archivedAt: now, updatedAt: now, updatedByUserId: input.userId })
        .where(eq(organizations.id, input.organizationId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'organization',
        targetId: input.organizationId,
        action: 'organization.archived',
        requestId: input.requestId,
        beforeMetadata: current,
        afterMetadata: { status: 'archived' },
      });
      const response = { organizationId: input.organizationId, status: 'archived' as const };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: input.organizationId,
      });
      return response;
    }
  );
}

export async function loadPartnerOrganizationManagement(
  database: Database,
  input: { userId: string; partnerOrganizationId: string; requestId: string }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.distributors.read',
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new OrganizationInvariantError('Partner organization required');
      }
      const permissions = new Set(
        [
          context.directAccess,
          context.inheritedAccess,
          context.platformAccess,
        ].flatMap((grant) =>
          grant ? grant.permissionKeys : []
        )
      );
      const rows = await transaction
        .select({
          id: organizations.id,
          name: organizations.name,
          status: organizations.status,
          timeZone: organizations.timeZone,
          defaultCurrency: organizations.defaultCurrency,
          verticalKey: distributorProfiles.verticalKey,
          verticalVersionId: distributorProfiles.verticalVersionId,
          verticalSchemaVersion: verticalVersions.schemaVersion,
          verticalDefinition: verticalVersions.definition,
          contactEmail: distributorProfiles.contactEmail,
          contactPhone: distributorProfiles.contactPhone,
          websiteUrl: distributorProfiles.websiteUrl,
          brandColor: distributorProfiles.brandColor,
          relationshipId: organizationRelationships.id,
          governedSince: organizationRelationships.validFrom,
        })
        .from(organizationRelationships)
        .innerJoin(
          organizations,
          eq(organizations.id, organizationRelationships.childOrganizationId)
        )
        .leftJoin(
          distributorProfiles,
          eq(distributorProfiles.organizationId, organizations.id)
        )
        .leftJoin(
          verticalVersions,
          eq(verticalVersions.id, distributorProfiles.verticalVersionId)
        )
        .where(
          and(
            eq(
              organizationRelationships.parentOrganizationId,
              input.partnerOrganizationId
            ),
            eq(organizationRelationships.type, 'governs'),
            eq(organizationRelationships.status, 'active'),
            lte(organizationRelationships.validFrom, sql`current_timestamp`),
            or(
              isNull(organizationRelationships.validUntil),
              gt(organizationRelationships.validUntil, sql`current_timestamp`)
            ),
            eq(organizations.type, 'distributor')
          )
        );
      return {
        partner: {
          id: context.selectedOrganization.id,
          name: context.selectedOrganization.name,
        },
        distributors: rows.map((row) => {
          if (
            !row.verticalKey ||
            !row.verticalVersionId ||
            !row.verticalSchemaVersion ||
            !row.verticalDefinition
          ) {
            throw new OrganizationInvariantError(
              'Governed Distributor is missing a vertical assignment'
            );
          }
          const definition = parseVerticalDefinition(
            row.verticalSchemaVersion,
            row.verticalDefinition
          );
          return {
            id: row.id,
            name: row.name,
            status: row.status,
            timeZone: row.timeZone,
            defaultCurrency: row.defaultCurrency,
            verticalKey: row.verticalKey,
            verticalVersionId: row.verticalVersionId,
            vertical: definition.presentation.label,
            relationshipId: row.relationshipId,
            governedSince: row.governedSince.toISOString(),
          };
        }),
        permissions: {
          canProvision: permissions.has('partner.distributors.provision'),
          canUpdate: permissions.has('partner.distributors.update'),
          canSuspend: permissions.has('partner.distributors.suspend'),
        },
      } satisfies PartnerOrganizationManagementModel;
    }
  );
}

export async function loadOrganizationSettings(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.organization.read`,
      requestId: input.requestId,
    },
    async ({ transaction, context }) => {
      const permissionKeys = new Set(
        [
          context.directAccess,
          context.inheritedAccess,
          context.platformAccess,
        ].flatMap((grant) =>
          grant ? grant.permissionKeys : []
        )
      );
      const rows = await transaction
        .select({
          id: organizations.id,
          type: organizations.type,
          name: organizations.name,
          slug: organizations.slug,
          status: organizations.status,
          timeZone: organizations.timeZone,
          defaultCurrency: organizations.defaultCurrency,
          legalName: partnerProfiles.legalName,
          supportEmail: partnerProfiles.supportEmail,
          billingEmail: partnerProfiles.billingEmail,
          verticalKey: distributorProfiles.verticalKey,
          verticalVersionId: distributorProfiles.verticalVersionId,
          verticalVersion: verticalVersions.version,
          verticalSchemaVersion: verticalVersions.schemaVersion,
          verticalDefinition: verticalVersions.definition,
          contactEmail: distributorProfiles.contactEmail,
          contactPhone: distributorProfiles.contactPhone,
          websiteUrl: distributorProfiles.websiteUrl,
          brandColor: distributorProfiles.brandColor,
        })
        .from(organizations)
        .leftJoin(partnerProfiles, eq(partnerProfiles.organizationId, organizations.id))
        .leftJoin(
          distributorProfiles,
          eq(distributorProfiles.organizationId, organizations.id)
        )
        .leftJoin(
          verticalVersions,
          eq(verticalVersions.id, distributorProfiles.verticalVersionId)
        )
        .where(eq(organizations.id, input.organizationId))
        .limit(1);
      if (!rows[0] || rows[0].type !== input.organizationType) {
        throw new OrganizationInvariantError('Organization not found');
      }
      const row = rows[0];
      if (
        row.type === 'distributor' &&
        (!row.verticalKey ||
          !row.verticalVersionId ||
          !row.verticalVersion ||
          !row.verticalSchemaVersion ||
          !row.verticalDefinition)
      ) {
        throw new OrganizationInvariantError(
          'Distributor is missing a vertical assignment'
        );
      }
      const vertical =
        row.type === 'distributor' &&
        row.verticalSchemaVersion &&
        row.verticalDefinition
          ? parseVerticalDefinition(
              row.verticalSchemaVersion,
              row.verticalDefinition
            ).presentation.label
          : null;
      return {
        id: row.id,
        type: row.type,
        name: row.name,
        slug: row.slug,
        status: row.status,
        timeZone: row.timeZone,
        defaultCurrency: row.defaultCurrency,
        legalName: row.legalName,
        supportEmail: row.supportEmail,
        billingEmail: row.billingEmail,
        verticalKey: row.verticalKey,
        verticalVersionId: row.verticalVersionId,
        verticalVersion: row.verticalVersion,
        vertical,
        contactEmail: row.contactEmail,
        contactPhone: row.contactPhone,
        websiteUrl: row.websiteUrl,
        brandColor: row.brandColor,
        canUpdate: permissionKeys.has(
          `${input.organizationType}.organization.update`
        ),
      } satisfies OrganizationSettingsModel;
    }
  );
}

export async function createGovernedDistributor(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    name: string;
    slug?: string;
    ownerEmail: string;
    verticalKey: string;
    contactEmail?: string | null;
    contactPhone?: string | null;
    websiteUrl?: string | null;
    brandColor?: string | null;
    timeZone: string;
    defaultCurrency: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const name = input.name.trim();
  const slug = normalizeOrganizationSlug(input.slug || name);
  if (!name || name.length > 200 || !slug || !isValidIanaTimeZone(input.timeZone)) {
    throw new OrganizationInvariantError('Distributor name is invalid');
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.distributors.provision',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new OrganizationInvariantError('Partner organization required');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.partnerOrganizationId,
        operation: 'distributor.provision',
        key: input.idempotencyKey,
        request: {
          name,
          slug,
          ownerEmail: input.ownerEmail.trim().toLowerCase(),
          verticalKey: input.verticalKey,
          timeZone: input.timeZone,
          defaultCurrency: input.defaultCurrency,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new OrganizationInvariantError('Provisioning request is incomplete');
        }
        return { distributorOrganizationId: claim.resourceId, status: 'active' as const };
      }

      const verticalAssignment = await findPublishedVerticalAssignment(
        transaction,
        { verticalKey: input.verticalKey }
      );
      const distributorOrganizationId = crypto.randomUUID();
      const relationshipId = crypto.randomUUID();
      const now = new Date();
      await transaction.insert(organizations).values({
        id: distributorOrganizationId,
        type: 'distributor',
        name,
        slug,
        status: 'active',
        timeZone: input.timeZone,
        defaultCurrency: input.defaultCurrency,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(distributorProfiles).values({
        organizationId: distributorOrganizationId,
        verticalKey: verticalAssignment.key,
        verticalVersionId: verticalAssignment.versionId,
        contactEmail: input.contactEmail?.trim().toLowerCase() || null,
        contactPhone: input.contactPhone?.trim() || null,
        websiteUrl: input.websiteUrl?.trim() || null,
        brandColor: input.brandColor?.trim().toUpperCase() || null,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(organizationRelationships).values({
        id: relationshipId,
        type: 'governs',
        parentOrganizationId: input.partnerOrganizationId,
        childOrganizationId: distributorOrganizationId,
        status: 'active',
        validFrom: now,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(distributorLaunches).values({
        distributorOrganizationId,
        state: 'mapping_required',
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.execute(sql`
        select set_config('app.selected_organization_id', ${distributorOrganizationId}, true)
      `);
      const initialOwnerInvitationId = await provisionOwnerInvitation(
        transaction,
        getInvitationTokenService(),
        {
          organizationId: distributorOrganizationId,
          organizationType: 'distributor',
          email: input.ownerEmail,
          actorUserId: input.userId,
          expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
        }
      );
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.partnerOrganizationId,
        targetType: 'organization',
        targetId: distributorOrganizationId,
        action: 'distributor.provisioned',
        requestId: input.requestId,
        afterMetadata: {
          name,
          relationshipId,
          slug,
          initialOwnerInvitationId,
          verticalKey: verticalAssignment.key,
          verticalVersionId: verticalAssignment.versionId,
          verticalVersion: verticalAssignment.version,
        },
      });
      await enqueueOutboxJob(transaction, {
        type: 'organization.distributor.provisioned',
        schemaVersion: 1,
        aggregateType: 'organization',
        aggregateId: distributorOrganizationId,
        organizationId: input.partnerOrganizationId,
        payload: { distributorOrganizationId, relationshipId },
        idempotencyKey: `distributor:${distributorOrganizationId}:provisioned`,
      });
      const response = {
        distributorOrganizationId,
        initialOwnerInvitationId,
        status: 'active' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: distributorOrganizationId,
      });
      return response;
    }
  );
}

export async function updateOrganizationSettings(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: OrganizationType;
    name: string;
    slug?: string | null;
    timeZone: string;
    defaultCurrency: string;
    legalName?: string | null;
    supportEmail?: string | null;
    billingEmail?: string | null;
    contactEmail?: string | null;
    contactPhone?: string | null;
    websiteUrl?: string | null;
    brandColor?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const name = input.name.trim();
  const slug = input.slug === undefined || input.slug === null
    ? undefined
    : normalizeOrganizationSlug(input.slug);
  if (
    !name ||
    name.length > 200 ||
    (input.slug !== undefined && !slug) ||
    !isValidIanaTimeZone(input.timeZone)
  ) {
    throw new OrganizationInvariantError('Organization name is invalid');
  }
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey: `${input.organizationType}.organization.update`,
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== input.organizationType) {
        throw new OrganizationInvariantError('Organization type changed');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.organizationId,
        operation: 'organization.settings.update',
        key: input.idempotencyKey,
        request: {
          name,
          slug: slug ?? null,
          timeZone: input.timeZone,
          defaultCurrency: input.defaultCurrency,
          legalName: input.legalName ?? null,
          supportEmail: input.supportEmail ?? null,
          billingEmail: input.billingEmail ?? null,
          contactEmail: input.contactEmail ?? null,
          contactPhone: input.contactPhone ?? null,
          websiteUrl: input.websiteUrl ?? null,
          brandColor: input.brandColor ?? null,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new OrganizationInvariantError('Settings update is incomplete');
        }
        return { organizationId: input.organizationId, status: 'updated' as const };
      }
      const beforeRows = await transaction
        .select({
          name: organizations.name,
          timeZone: organizations.timeZone,
          defaultCurrency: organizations.defaultCurrency,
        })
        .from(organizations)
        .where(eq(organizations.id, input.organizationId))
        .limit(1)
        .for('update');
      if (!beforeRows[0]) {
        throw new OrganizationInvariantError('Organization not found');
      }
      await transaction
        .update(organizations)
        .set({
          name,
          ...(slug ? { slug } : {}),
          timeZone: input.timeZone,
          defaultCurrency: input.defaultCurrency,
          updatedAt: sql`current_timestamp`,
          updatedByUserId: input.userId,
        })
        .where(eq(organizations.id, input.organizationId));
      if (input.organizationType === 'partner') {
        await transaction
          .insert(partnerProfiles)
          .values({
            organizationId: input.organizationId,
            legalName: input.legalName?.trim() || null,
            supportEmail: input.supportEmail?.trim().toLowerCase() || null,
            billingEmail: input.billingEmail?.trim().toLowerCase() || null,
            createdByUserId: input.userId,
            updatedByUserId: input.userId,
          })
          .onConflictDoUpdate({
            target: partnerProfiles.organizationId,
            set: {
              legalName: input.legalName?.trim() || null,
              supportEmail: input.supportEmail?.trim().toLowerCase() || null,
              billingEmail: input.billingEmail?.trim().toLowerCase() || null,
              updatedAt: sql`current_timestamp`,
              updatedByUserId: input.userId,
            },
          });
      } else {
        const updatedProfiles = await transaction
          .update(distributorProfiles)
          .set({
            contactEmail: input.contactEmail?.trim().toLowerCase() || null,
            contactPhone: input.contactPhone?.trim() || null,
            websiteUrl: input.websiteUrl?.trim() || null,
            brandColor: input.brandColor?.trim().toUpperCase() || null,
            updatedAt: sql`current_timestamp`,
            updatedByUserId: input.userId,
          })
          .where(eq(distributorProfiles.organizationId, input.organizationId))
          .returning({ organizationId: distributorProfiles.organizationId });
        if (!updatedProfiles[0]) {
          throw new OrganizationInvariantError(
            'Distributor profile not found'
          );
        }
      }
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.organizationId,
        targetType: 'organization',
        targetId: input.organizationId,
        action: 'organization.settings_updated',
        requestId: input.requestId,
        beforeMetadata: beforeRows[0],
        afterMetadata: {
          name,
          timeZone: input.timeZone,
          defaultCurrency: input.defaultCurrency,
        },
      });
      const response = {
        organizationId: input.organizationId,
        status: 'updated' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: input.organizationId,
      });
      return response;
    }
  );
}

export async function updateGovernedDistributorStatus(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    distributorOrganizationId: string;
    status: Extract<OrganizationStatus, 'active' | 'suspended'>;
    idempotencyKey: string;
    requestId: string;
  }
) {
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.partnerOrganizationId,
      permissionKey: 'partner.distributors.suspend',
      requestId: input.requestId,
    },
    async ({ transaction, context, decision }) => {
      if (context.selectedOrganization.type !== 'partner') {
        throw new OrganizationInvariantError('Partner organization required');
      }
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        organizationId: input.partnerOrganizationId,
        operation: 'distributor.status.update',
        key: input.idempotencyKey,
        request: {
          distributorOrganizationId: input.distributorOrganizationId,
          status: input.status,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed') {
          throw new OrganizationInvariantError('Status update is incomplete');
        }
        return {
          distributorOrganizationId: input.distributorOrganizationId,
          status: input.status,
        };
      }
      await transaction.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${input.distributorOrganizationId}, 0))`
      );
      const rows = await transaction
        .select({ status: organizations.status })
        .from(organizationRelationships)
        .innerJoin(
          organizations,
          eq(organizations.id, organizationRelationships.childOrganizationId)
        )
        .where(
          and(
            eq(
              organizationRelationships.parentOrganizationId,
              input.partnerOrganizationId
            ),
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
            ),
            eq(organizations.type, 'distributor')
          )
        )
        .limit(1)
        .for('update');
      if (!rows[0] || rows[0].status === 'archived') {
        throw new OrganizationInvariantError('Governed Distributor not found');
      }
      if (!canTransitionOrganizationStatus(rows[0].status, input.status)) {
        throw new OrganizationInvariantError(
          `Cannot change Distributor from ${rows[0].status} to ${input.status}`
        );
      }
      await transaction
        .update(organizations)
        .set({
          status: input.status,
          archivedAt: null,
          updatedAt: sql`current_timestamp`,
          updatedByUserId: input.userId,
        })
        .where(eq(organizations.id, input.distributorOrganizationId));
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: input.partnerOrganizationId,
        targetType: 'organization',
        targetId: input.distributorOrganizationId,
        action: `distributor.${input.status}`,
        requestId: input.requestId,
        beforeMetadata: { status: rows[0].status },
        afterMetadata: { status: input.status },
      });
      await enqueueOutboxJob(transaction, {
        type: 'organization.distributor.status_changed',
        schemaVersion: 1,
        aggregateType: 'organization',
        aggregateId: input.distributorOrganizationId,
        organizationId: input.partnerOrganizationId,
        payload: {
          distributorOrganizationId: input.distributorOrganizationId,
          status: input.status,
        },
        idempotencyKey: `distributor:${input.distributorOrganizationId}:status:${input.status}:${claim.requestHash}`,
      });
      const response = {
        distributorOrganizationId: input.distributorOrganizationId,
        status: input.status,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 200,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: input.distributorOrganizationId,
      });
      return response;
    }
  );
}

export async function createPartnerOrganization(
  database: Database,
  input: {
    userId: string;
    name: string;
    slug?: string;
    ownerEmail: string;
    legalName?: string | null;
    supportEmail?: string | null;
    billingEmail?: string | null;
    timeZone: string;
    defaultCurrency: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const name = input.name.trim();
  const slug = normalizeOrganizationSlug(input.slug || name);
  if (!name || name.length > 200 || !slug || !isValidIanaTimeZone(input.timeZone)) {
    throw new OrganizationInvariantError('Partner name is invalid');
  }
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.organizations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const claim = await claimIdempotencyKey(transaction, {
        actorUserId: input.userId,
        operation: 'partner.create',
        key: input.idempotencyKey,
        request: {
          name,
          slug,
          ownerEmail: input.ownerEmail.trim().toLowerCase(),
          legalName: input.legalName ?? null,
          supportEmail: input.supportEmail ?? null,
          billingEmail: input.billingEmail ?? null,
          timeZone: input.timeZone,
          defaultCurrency: input.defaultCurrency,
        },
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      });
      if (claim.kind === 'replay') {
        if (claim.state !== 'completed' || !claim.resourceId) {
          throw new OrganizationInvariantError('Partner creation is incomplete');
        }
        return { partnerOrganizationId: claim.resourceId, status: 'active' as const };
      }

      const partnerOrganizationId = crypto.randomUUID();
      await transaction.insert(organizations).values({
        id: partnerOrganizationId,
        type: 'partner',
        name,
        slug,
        status: 'active',
        timeZone: input.timeZone,
        defaultCurrency: input.defaultCurrency,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(partnerProfiles).values({
        organizationId: partnerOrganizationId,
        legalName: input.legalName?.trim() || null,
        supportEmail: input.supportEmail?.trim().toLowerCase() || null,
        billingEmail: input.billingEmail?.trim().toLowerCase() || null,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.execute(sql`
        select set_config(
          'app.selected_organization_id',
          ${partnerOrganizationId},
          true
        )
      `);
      const initialOwnerInvitationId = await provisionOwnerInvitation(
        transaction,
        getInvitationTokenService(),
        {
          organizationId: partnerOrganizationId,
          organizationType: 'partner',
          email: input.ownerEmail,
          actorUserId: input.userId,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        }
      );
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: partnerOrganizationId,
        targetType: 'organization',
        targetId: partnerOrganizationId,
        action: 'partner.created',
        requestId: input.requestId,
        afterMetadata: { name, slug, initialOwnerInvitationId },
      });
      const response = {
        partnerOrganizationId,
        initialOwnerInvitationId,
        status: 'active' as const,
      };
      await completeIdempotencyKey(transaction, {
        id: claim.id,
        state: 'completed',
        responseStatus: 201,
        responseEnvelope: response,
        resourceType: 'organization',
        resourceId: partnerOrganizationId,
      });
      return response;
    }
  );
}
