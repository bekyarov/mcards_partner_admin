import type { DatabaseExecutor } from '@/lib/db';
import type { AuthorizationDecision } from '@/modules/identity-access/domain/authorization';
import type {
  AuditAccessPath,
  AuditActorType,
  AuditMetadata,
} from '../domain/audit';
import { auditEvents } from '../infrastructure/db/schema';

export type AppendAuditEventInput = {
  actorType: AuditActorType;
  actorUserId?: string | null;
  selectedOrganizationId?: string | null;
  accessPath: AuditAccessPath;
  inheritedPartnerOrganizationId?: string | null;
  targetType: string;
  targetId: string;
  action: string;
  requestId: string;
  beforeMetadata?: AuditMetadata | null;
  afterMetadata?: AuditMetadata | null;
  metadata?: AuditMetadata;
};

export async function appendAuditEvent(
  database: DatabaseExecutor,
  input: AppendAuditEventInput
) {
  const rows = await database
    .insert(auditEvents)
    .values({
      actorType: input.actorType,
      actorUserId: input.actorUserId ?? null,
      selectedOrganizationId: input.selectedOrganizationId ?? null,
      accessPath: input.accessPath,
      inheritedPartnerOrganizationId:
        input.inheritedPartnerOrganizationId ?? null,
      targetType: input.targetType,
      targetId: input.targetId,
      action: input.action,
      requestId: input.requestId,
      beforeMetadata: input.beforeMetadata ?? null,
      afterMetadata: input.afterMetadata ?? null,
      metadata: input.metadata ?? {},
    })
    .returning({ id: auditEvents.id, occurredAt: auditEvents.occurredAt });

  return rows[0];
}

export function auditActorFromAuthorization(
  userId: string,
  decision: AuthorizationDecision
): Pick<
  AppendAuditEventInput,
  | 'actorType'
  | 'actorUserId'
  | 'accessPath'
  | 'inheritedPartnerOrganizationId'
> {
  return {
    actorType: 'user',
    actorUserId: userId,
    accessPath: decision.path,
    inheritedPartnerOrganizationId:
      decision.governingPartnerOrganizationId,
  };
}
