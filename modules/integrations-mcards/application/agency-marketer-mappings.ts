import { and, desc, eq, sql } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { appendAuditEvent } from '@/modules/governance-audit';
import { withAuthorizedPlatformRequest } from '@/modules/identity-access/application/platform-authorization';
import { organizations } from '@/modules/organizations/infrastructure/db/schema';
import {
  agencyMarketerMappings,
  externalConnections,
} from '../infrastructure/db/schema';

export async function createAgencyMarketerMapping(
  database: Database,
  input: {
    userId: string;
    partnerOrganizationId: string;
    connectionId: string;
    marketerExternalId: string;
    associationConfirmed: true;
    reviewNote?: string | null;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const [target] = await transaction
        .select({
          organizationType: organizations.type,
          connectionStatus: externalConnections.status,
        })
        .from(organizations)
        .innerJoin(
          externalConnections,
          eq(externalConnections.id, input.connectionId)
        )
        .where(eq(organizations.id, input.partnerOrganizationId))
        .limit(1);
      if (
        !target ||
        target.organizationType !== 'partner' ||
        target.connectionStatus !== 'active'
      ) {
        throw new Error('agency_marketer_mapping_target_invalid');
      }
      const [existing] = await transaction
        .select({ id: agencyMarketerMappings.id })
        .from(agencyMarketerMappings)
        .where(
          and(
            eq(
              agencyMarketerMappings.partnerOrganizationId,
              input.partnerOrganizationId
            ),
            eq(agencyMarketerMappings.connectionId, input.connectionId),
            eq(agencyMarketerMappings.status, 'active')
          )
        )
        .limit(1);
      if (existing) throw new Error('agency_marketer_mapping_already_active');
      const [row] = await transaction
        .insert(agencyMarketerMappings)
        .values({
          partnerOrganizationId: input.partnerOrganizationId,
          connectionId: input.connectionId,
          version: sql<number>`(
            select coalesce(max(${agencyMarketerMappings.version}), 0) + 1
            from ${agencyMarketerMappings}
            where ${agencyMarketerMappings.partnerOrganizationId} = ${input.partnerOrganizationId}
              and ${agencyMarketerMappings.connectionId} = ${input.connectionId}
          )`,
          marketerExternalId: input.marketerExternalId,
          status: 'active',
          associationConfirmed: input.associationConfirmed,
          confirmedByUserId: input.userId,
          reviewNote: input.reviewNote?.trim() || null,
          createdByUserId: input.userId,
          updatedByUserId: input.userId,
        })
        .returning();
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        selectedOrganizationId: input.partnerOrganizationId,
        targetType: 'agency_marketer_mapping',
        targetId: row.id,
        action: 'agency_marketer_mapping.created',
        requestId: input.requestId,
        afterMetadata: {
          partnerOrganizationId: input.partnerOrganizationId,
          connectionId: input.connectionId,
          marketerExternalId: input.marketerExternalId,
          version: row.version,
          associationConfirmed: true,
        },
      });
      return {
        id: row.id,
        version: row.version,
        status: row.status,
        marketerExternalId: row.marketerExternalId,
      };
    }
  );
}

export async function retireAgencyMarketerMapping(
  database: Database,
  input: {
    userId: string;
    mappingId: string;
    reason: string;
    requestId: string;
  }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.manage',
      requestId: input.requestId,
    },
    async ({ transaction, decision }) => {
      const now = new Date();
      const [row] = await transaction
        .update(agencyMarketerMappings)
        .set({
          status: 'retired',
          retiredAt: now,
          retiredByUserId: input.userId,
          updatedAt: now,
          updatedByUserId: input.userId,
          reviewNote: input.reason.trim(),
        })
        .where(
          and(
            eq(agencyMarketerMappings.id, input.mappingId),
            eq(agencyMarketerMappings.status, 'active')
          )
        )
        .returning();
      if (!row) throw new Error('agency_marketer_mapping_not_found');
      await appendAuditEvent(transaction, {
        actorType: 'user',
        actorUserId: input.userId,
        accessPath: decision.path,
        selectedOrganizationId: row.partnerOrganizationId,
        targetType: 'agency_marketer_mapping',
        targetId: row.id,
        action: 'agency_marketer_mapping.retired',
        requestId: input.requestId,
        beforeMetadata: { status: 'active' },
        afterMetadata: { status: 'retired', reason: input.reason.trim() },
      });
      return { id: row.id, status: row.status };
    }
  );
}

export async function listAgencyMarketerMappings(
  database: Database,
  input: { userId: string; requestId: string }
) {
  return withAuthorizedPlatformRequest(
    database,
    {
      userId: input.userId,
      permissionKey: 'platform.integrations.read',
      requestId: input.requestId,
    },
    async ({ transaction }) =>
      transaction
        .select({
          id: agencyMarketerMappings.id,
          partnerOrganizationId:
            agencyMarketerMappings.partnerOrganizationId,
          connectionId: agencyMarketerMappings.connectionId,
          version: agencyMarketerMappings.version,
          marketerExternalId: agencyMarketerMappings.marketerExternalId,
          status: agencyMarketerMappings.status,
          associationConfirmed: agencyMarketerMappings.associationConfirmed,
          confirmedAt: agencyMarketerMappings.confirmedAt,
          reviewNote: agencyMarketerMappings.reviewNote,
          retiredAt: agencyMarketerMappings.retiredAt,
        })
        .from(agencyMarketerMappings)
        .orderBy(
          agencyMarketerMappings.partnerOrganizationId,
          desc(agencyMarketerMappings.version)
        )
  );
}
