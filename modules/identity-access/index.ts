export {
  accessPaths,
  accessScopeTypes,
  AccessInvariantError,
  effectiveMembershipStatuses,
  effectiveMembershipStatusAt,
  isAccessScopeCompatibleWithOrganization,
  isCurrentMembershipAt,
  isRoleCompatibleWithOrganization,
  membershipStatuses,
  permissionRiskLevels,
  roleScopeTypes,
  supportElevationGrant,
  supportElevationProfiles,
  supportElevationStatuses,
} from './domain/access';
export type {
  AccessPath,
  AccessScopeType,
  EffectiveMembershipStatus,
  MembershipPeriod,
  MembershipStatus,
  PermissionRiskLevel,
  RoleScopeType,
  SupportElevationProfile,
  SupportElevationStatus,
} from './domain/access';

export { permissionCatalog, systemRoleCatalog } from './domain/catalog';
export type {
  PermissionKey,
  SystemRoleDefinition,
} from './domain/catalog';

export {
  accessReviewDecisions,
  accessReviewEscalationState,
  accessReviewStatuses,
  AccessReviewInvariantError,
  canCompleteAccessReview,
} from './domain/access-review';
export type {
  AccessReviewDecision,
  AccessReviewStatus,
} from './domain/access-review';
export {
  decideAccessReviewItem,
  loadAccessReviews,
  openAccessReview,
} from './application/access-reviews';
export { runInvitationMaintenance } from './application/identity-maintenance';

export {
  canAcceptInvitation,
  canTransitionInvitation,
  createInvitationToken,
  effectiveInvitationStatus,
  hashInvitationToken,
  invitationBatchSources,
  invitationBatchStatuses,
  invitationRowDecisions,
  invitationRowPreflightStatuses,
  invitationRowResultStatuses,
  InvitationInvariantError,
  invitationStatuses,
  isInvitationScopeShapeValid,
  isValidInvitationEmail,
  normalizeInvitationEmail,
} from './domain/invitation';

export {
  loadOrganizationUserManagement,
} from './application/user-management';
export type {
  ManagedInvitation,
  ManagedMembership,
  OrganizationUserManagementModel,
} from './application/user-management';

export {
  listAccessibleWorkspaces,
  selectAccessibleWorkspace,
} from './application/accessible-workspaces';
export type { AccessibleWorkspace } from './application/accessible-workspaces';
export {
  organizationAdminPath,
  selectedOrganizationCookieNames,
} from './application/organization-selection';

export {
  acceptInvitation,
  InvitationClaimError,
} from './application/invitations/accept-invitation';
export type {
  AcceptInvitationInput,
  AcceptInvitationResult,
} from './application/invitations/accept-invitation';
export { loadInvitationClaim } from './application/invitations/load-invitation-claim';
export type { InvitationClaimModel } from './application/invitations/load-invitation-claim';
export {
  InvitationManagementError,
  resendInvitation,
  revokeInvitation,
} from './application/invitations/manage-invitation';
export { preflightInvitationBatch } from './application/invitations/preflight-invitation-batch';
export type { InvitationBatchPreflightRow } from './application/invitations/preflight-invitation-batch';
export { submitInvitationBatch } from './application/invitations/submit-invitation-batch';
export {
  loadInvitationBatchHistory,
  retryInvitationBatchDeliveries,
} from './application/invitations/invitation-batch-history';
export type {
  InvitationBatchHistoryModel,
  InvitationDeliveryStatus,
} from './application/invitations/invitation-batch-history';
export {
  MembershipManagementError,
  updateMembershipStatus,
} from './application/manage-membership';
export { updateMembershipGrant } from './application/update-membership-grant';
export {
  transferOrganizationOwnership,
  updateMembershipValidity,
} from './application/membership-lifecycle';
export {
  decideSupportElevation,
  loadSupportElevationManagement,
  requestSupportElevation,
  revokeOwnSupportElevation,
  SupportElevationError,
} from './application/support-elevation';
export type { SupportElevationManagementModel } from './application/support-elevation';
export {
  authorizePlatformPermission,
  hasPlatformPermission,
  withAuthorizedPlatformRequest,
} from './application/platform-authorization';
export {
  IdentityManagementError,
  loadPlatformUserManagement,
  updateUserIdentity,
} from './application/platform-user-management';

export {
  InvitationConflictError,
  issueInvitation,
} from './application/invitations/issue-invitation';
export { provisionOwnerInvitation } from './application/invitations/provision-owner-invitation';
export type {
  IssueInvitationInput,
  IssueInvitationResult,
} from './application/invitations/issue-invitation';
export type {
  InvitationBatchSource,
  InvitationBatchStatus,
  InvitationLifecycle,
  InvitationRowDecision,
  InvitationRowPreflightStatus,
  InvitationRowResultStatus,
  InvitationScope,
  InvitationStatus,
} from './domain/invitation';

export {
  authorizePermission,
  RequestAccessDeniedError,
} from './domain/authorization';
export type {
  AuthorizationDecision,
  RequestAccessGrant,
  RequestContext,
} from './domain/authorization';

export {
  applyAuthorizationDecisionToTransaction,
  resolveRequestContext,
  resolveRequestContextInTransaction,
  withAuthorizedRequest,
} from './application/request-context';

export {
  currentMembershipPredicate,
  findCurrentDirectMembership,
  findCurrentPlatformMembership,
  loadPlatformAuthorizationGrant,
  loadActiveSupportElevation,
  loadMembershipAuthorizationGrant,
  membershipScopeIncludesDistributor,
} from './infrastructure/db/queries';
