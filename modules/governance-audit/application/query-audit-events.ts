import { and, desc, eq, lt, or } from 'drizzle-orm';
import type { Database } from '@/lib/db';
import { withAuthorizedRequest } from '@/modules/identity-access/application/request-context';
import type { OrganizationType } from '@/modules/organizations/domain/organization';
import { decodeKeysetCursor, encodeKeysetCursor, normalizedPageSize } from '@/platform/api';
import { auditEvents } from '../infrastructure/db/schema';

export async function loadOrganizationAuditHistory(
  database: Database,
  input: {
    userId: string;
    organizationId: string;
    organizationType: Extract<OrganizationType, 'partner' | 'distributor'>;
    requestId: string;
    cursor?: string | null;
    pageSize?: number;
  }
) {
  const pageSize = normalizedPageSize(input.pageSize, {
    default: 50,
    maximum: 100,
  });
  const cursor = input.cursor ? decodeKeysetCursor(input.cursor) : null;
  return withAuthorizedRequest(
    database,
    {
      userId: input.userId,
      selectedOrganizationId: input.organizationId,
      permissionKey:
        input.organizationType === 'partner'
          ? 'partner.audit.read'
          : 'distributor.audit.read',
      requestId: input.requestId,
    },
    async ({ transaction }) => {
      const rows = await transaction
        .select({
          id: auditEvents.id,
          actorType: auditEvents.actorType,
          actorUserId: auditEvents.actorUserId,
          accessPath: auditEvents.accessPath,
          action: auditEvents.action,
          targetType: auditEvents.targetType,
          targetId: auditEvents.targetId,
          requestId: auditEvents.requestId,
          occurredAt: auditEvents.occurredAt,
        })
        .from(auditEvents)
        .where(
          and(
            eq(auditEvents.selectedOrganizationId, input.organizationId),
            cursor
              ? or(
                  lt(auditEvents.occurredAt, new Date(cursor.at)),
                  and(
                    eq(auditEvents.occurredAt, new Date(cursor.at)),
                    lt(auditEvents.id, cursor.id)
                  )
                )
              : undefined
          )
        )
        .orderBy(desc(auditEvents.occurredAt), desc(auditEvents.id))
        .limit(pageSize + 1);
      const hasMore = rows.length > pageSize;
      const page = rows.slice(0, pageSize);
      const last = page.at(-1);
      return {
        events: page.map((event) => ({
          ...event,
          occurredAt: event.occurredAt.toISOString(),
        })),
        nextCursor:
          hasMore && last
            ? encodeKeysetCursor({
                timestamp: last.occurredAt,
                id: last.id,
              })
            : null,
      };
    }
  );
}
