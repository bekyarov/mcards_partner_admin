import type { AccessScopeType } from './access';

export const invitationStatuses = [
  'pending',
  'accepted',
  'revoked',
  'expired',
] as const;
export type InvitationStatus = (typeof invitationStatuses)[number];

export const invitationBatchStatuses = [
  'draft',
  'preflighted',
  'submitting',
  'completed',
  'partially_completed',
  'failed',
] as const;
export type InvitationBatchStatus = (typeof invitationBatchStatuses)[number];

export const invitationBatchSources = ['paste', 'csv'] as const;
export type InvitationBatchSource = (typeof invitationBatchSources)[number];

export const invitationRowPreflightStatuses = [
  'ready_new_user',
  'ready_existing_user',
  'pending_invitation',
  'existing_member',
  'invalid',
  'unauthorized',
  'relationship_invalid',
  'duplicate_in_batch',
] as const;
export type InvitationRowPreflightStatus =
  (typeof invitationRowPreflightStatuses)[number];

export const invitationRowDecisions = [
  'invite',
  'keep',
  'resend',
  'replace',
  'skip',
] as const;
export type InvitationRowDecision = (typeof invitationRowDecisions)[number];

export const invitationRowResultStatuses = [
  'pending',
  'created',
  'resent',
  'skipped',
  'failed',
] as const;
export type InvitationRowResultStatus =
  (typeof invitationRowResultStatuses)[number];

export type InvitationLifecycle = {
  status: InvitationStatus;
  expiresAt: Date;
};

const allowedInvitationTransitions: Record<
  InvitationStatus,
  readonly InvitationStatus[]
> = {
  pending: ['accepted', 'revoked', 'expired'],
  accepted: [],
  revoked: [],
  expired: [],
};

export function effectiveInvitationStatus(
  invitation: InvitationLifecycle,
  at: Date
): InvitationStatus {
  if (
    invitation.status === 'pending' &&
    invitation.expiresAt.getTime() <= at.getTime()
  ) {
    return 'expired';
  }

  return invitation.status;
}

export function canTransitionInvitation(
  from: InvitationStatus,
  to: InvitationStatus
): boolean {
  return allowedInvitationTransitions[from].includes(to);
}

export function canAcceptInvitation(
  invitation: InvitationLifecycle,
  at: Date
): boolean {
  return effectiveInvitationStatus(invitation, at) === 'pending';
}

export function normalizeInvitationEmail(email: string): string {
  return email.trim().normalize('NFKC').toLowerCase();
}

export function isValidInvitationEmail(email: string): boolean {
  const normalized = normalizeInvitationEmail(email);
  if (normalized.length === 0 || normalized.length > 320) return false;

  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    ''
  );
}

export async function hashInvitationToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(token)
  );
  return bytesToHex(new Uint8Array(digest));
}

export async function createInvitationToken(): Promise<{
  token: string;
  tokenHash: string;
}> {
  const entropy = crypto.getRandomValues(new Uint8Array(32));
  const token = bytesToHex(entropy);

  return { token, tokenHash: await hashInvitationToken(token) };
}

export type InvitationScope = {
  type: AccessScopeType;
  distributorOrganizationIds: readonly string[];
};

export function isInvitationScopeShapeValid(scope: InvitationScope): boolean {
  const uniqueDistributorIds = new Set(scope.distributorOrganizationIds);
  if (uniqueDistributorIds.size !== scope.distributorOrganizationIds.length) {
    return false;
  }

  return scope.type === 'selected_distributors'
    ? scope.distributorOrganizationIds.length > 0
    : scope.distributorOrganizationIds.length === 0;
}

export class InvitationInvariantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvitationInvariantError';
  }
}
