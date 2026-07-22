import { and, eq, gt, isNull, lte, or, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import {
  appendAuditEvent,
  auditActorFromAuthorization,
} from '@/modules/governance-audit';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import {
  membershipAccessScopes,
  membershipRoles,
  organizationMemberships,
  roleTemplates,
} from '@/modules/identity-access/infrastructure/db/schema';
import { claimIdempotencyKey, completeIdempotencyKey } from '@/platform/idempotency';
import { enqueueOutboxJob } from '@/platform/jobs';
import type { OrganizationStatus, OrganizationType } from '../domain/organization';
import {
  canTransitionOrganizationStatus,
  isValidIanaTimeZone,
  OrganizationInvariantError,
} from '../domain/organization';
import {
  distributorProfiles,
  organizationRelationships,
  organizations,
  partnerProfiles,
} from '../infrastructure/db/schema';

export type GovernedDistributor = {
  id: string;
  name: string;
  status: OrganizationStatus;
  timeZone: string;
  defaultCurrency: string;
  vertical: string | null;
  relationshipId: string;
  governedSince: string;
};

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
  status: OrganizationStatus;
  timeZone: string;
  defaultCurrency: string;
  legalName: string | null;
  supportEmail: string | null;
  billingEmail: string | null;
  vertical: string | null;
  canUpdate: boolean;
};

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
          vertical: distributorProfiles.vertical,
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
        distributors: rows.map((row) => ({
          ...row,
          governedSince: row.governedSince.toISOString(),
        })),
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
          status: organizations.status,
          timeZone: organizations.timeZone,
          defaultCurrency: organizations.defaultCurrency,
          legalName: partnerProfiles.legalName,
          supportEmail: partnerProfiles.supportEmail,
          billingEmail: partnerProfiles.billingEmail,
          vertical: distributorProfiles.vertical,
        })
        .from(organizations)
        .leftJoin(partnerProfiles, eq(partnerProfiles.organizationId, organizations.id))
        .leftJoin(
          distributorProfiles,
          eq(distributorProfiles.organizationId, organizations.id)
        )
        .where(eq(organizations.id, input.organizationId))
        .limit(1);
      if (!rows[0] || rows[0].type !== input.organizationType) {
        throw new OrganizationInvariantError('Organization not found');
      }
      return {
        ...rows[0],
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
    vertical?: string | null;
    timeZone: string;
    defaultCurrency: string;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const name = input.name.trim();
  if (!name || name.length > 200 || !isValidIanaTimeZone(input.timeZone)) {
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
          vertical: input.vertical ?? null,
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

      const distributorOrganizationId = crypto.randomUUID();
      const relationshipId = crypto.randomUUID();
      const now = new Date();
      await transaction.insert(organizations).values({
        id: distributorOrganizationId,
        type: 'distributor',
        name,
        status: 'active',
        timeZone: input.timeZone,
        defaultCurrency: input.defaultCurrency,
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(distributorProfiles).values({
        organizationId: distributorOrganizationId,
        vertical: input.vertical?.trim() || null,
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
          vertical: input.vertical ?? null,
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
    timeZone: string;
    defaultCurrency: string;
    legalName?: string | null;
    supportEmail?: string | null;
    billingEmail?: string | null;
    vertical?: string | null;
    idempotencyKey: string;
    requestId: string;
  }
) {
  const name = input.name.trim();
  if (!name || name.length > 200 || !isValidIanaTimeZone(input.timeZone)) {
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
          timeZone: input.timeZone,
          defaultCurrency: input.defaultCurrency,
          legalName: input.legalName ?? null,
          supportEmail: input.supportEmail ?? null,
          billingEmail: input.billingEmail ?? null,
          vertical: input.vertical ?? null,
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
        await transaction
          .insert(distributorProfiles)
          .values({
            organizationId: input.organizationId,
            vertical: input.vertical?.trim() || null,
            createdByUserId: input.userId,
            updatedByUserId: input.userId,
          })
          .onConflictDoUpdate({
            target: distributorProfiles.organizationId,
            set: {
              vertical: input.vertical?.trim() || null,
              updatedAt: sql`current_timestamp`,
              updatedByUserId: input.userId,
            },
          });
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
  if (!name || name.length > 200 || !isValidIanaTimeZone(input.timeZone)) {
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

      const ownerRoles = await transaction
        .select({ id: roleTemplates.id })
        .from(roleTemplates)
        .where(
          and(
            eq(roleTemplates.key, 'partner_owner'),
            eq(roleTemplates.scopeType, 'partner'),
            isNull(roleTemplates.ownerOrganizationId),
            isNull(roleTemplates.archivedAt)
          )
        )
        .limit(1);
      if (!ownerRoles[0]) {
        throw new OrganizationInvariantError(
          'System authorization catalog has not been synchronized'
        );
      }
      const partnerOrganizationId = crypto.randomUUID();
      const membershipId = crypto.randomUUID();
      await transaction.insert(organizations).values({
        id: partnerOrganizationId,
        type: 'partner',
        name,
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
      await transaction.insert(organizationMemberships).values({
        id: membershipId,
        userId: input.userId,
        organizationId: partnerOrganizationId,
        status: 'active',
        validFrom: new Date(),
        createdByUserId: input.userId,
        updatedByUserId: input.userId,
      });
      await transaction.insert(membershipRoles).values({
        membershipId,
        roleTemplateId: ownerRoles[0].id,
        grantedByUserId: input.userId,
      });
      await transaction.insert(membershipAccessScopes).values({
        membershipId,
        scopeType: 'all_governed',
        grantedByUserId: input.userId,
      });
      await appendAuditEvent(transaction, {
        ...auditActorFromAuthorization(input.userId, decision),
        selectedOrganizationId: partnerOrganizationId,
        targetType: 'organization',
        targetId: partnerOrganizationId,
        action: 'partner.created',
        requestId: input.requestId,
        afterMetadata: { name, initialOwnerMembershipId: membershipId },
      });
      const response = { partnerOrganizationId, status: 'active' as const };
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
