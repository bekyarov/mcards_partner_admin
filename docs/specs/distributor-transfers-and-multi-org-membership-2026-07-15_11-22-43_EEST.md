These scenarios change one important part of the design: a distributor should be an independent organization associated with an agency through a time-bound relationship—not a permanently nested record owned by one agency.

## Revised organization model

Use a unified organization model:

```text
organizations
  id
  type: agency | distributor
  name
  slug
  status

organization_relationships
  parent_organization_id
  child_organization_id
  type: governs
  valid_from
  valid_until
  status
```

Agency-specific and distributor-specific data can live in extension tables:

```text
agency_profiles
  organization_id

distributor_profiles
  organization_id
  current_agency_id   // optional optimized pointer
  distributor_type
```

This gives every agency and distributor a stable identity. Moving a distributor changes its active `governs` relationship; it does not recreate the distributor or change its ID.

## Multi-organization users

Replace all global domain roles with organization memberships:

```text
organization_memberships
  id
  user_id
  organization_id
  status
  valid_from
  valid_until

membership_roles
  membership_id
  role_template_id
```

A single user could therefore have:

```text
User: Maria
├── Agency A        → agency_admin
├── Agency B        → agency_analyst
├── Distributor X    → distributor_owner
├── Distributor Y    → distributor_marketer
└── Distributor Z    → distributor_analyst
```

Important behavior:

- Users have one identity and one login.
- Memberships are independent.
- A user can have direct memberships in any number of agencies or distributors.
- Agency roles may grant inherited access to currently governed distributors.
- Direct distributor membership remains valid when the distributor moves.
- A role is always evaluated in the selected organization context.
- Sessions should contain identity, not a single authoritative role.
- Memberships must be loaded and verified server-side for every protected request.

This means `homeForRole()` should eventually become organization selection:

```text
Login
  → one accessible organization: open it
  → multiple organizations: open organization switcher
  → optionally remember last selected organization per user
```

The current agency/distributor switchers should be driven by these memberships rather than fixtures or local storage.

## Direct versus inherited access

Authorization should distinguish two sources:

### Direct access

The user has a membership in the distributor itself.

```text
Distributor X → distributor_operator
```

This access follows the distributor during a transfer.

### Inherited access

The user is an agency administrator and the agency currently governs the distributor.

```text
Agency A → agency_admin
Agency A governs Distributor X
Therefore user can administer Distributor X
```

When Distributor X moves to Agency B:

- Agency A’s inherited access ends.
- Agency B’s inherited access begins.
- Direct Distributor X memberships remain.
- No user accounts need to be copied or recreated.

The authorization context should preserve the access path:

```ts
type AuthorizationContext = {
  userId: string;
  organizationId: string;
  directMembership?: Membership;
  inheritedMembership?: {
    partnerMembership: Membership;
    relationship: OrganizationRelationship;
  };
};
```

Audit records can then distinguish:

```text
Maria published the card
Access: inherited agency_admin through Agency A
Target: Distributor X
```

## Distributor transfer workflow

A transfer should be an explicit workflow, not a direct update to `agency_id`.

```text
distributor_transfers
  id
  distributor_id
  source_agency_id
  target_agency_id
  status
  requested_by
  requested_at
  source_approved_by
  target_approved_by
  scheduled_for
  completed_at
  reason
  metadata
```

Suggested state machine:

```text
draft
  → requested
  → source_approved
  → target_approved
  → scheduled
  → executing
  → completed

requested/scheduled → cancelled
executing → failed
```

Depending on business rules, a platform administrator could override one or both approvals, but the override must be audited.

### Transfer transaction

At execution time:

1. Lock the distributor and active relationship.
2. Confirm there is no other active transfer.
3. Close the source relationship with `valid_until`.
4. Create the target relationship with `valid_from`.
5. Update the optimized `current_agency_id`, if retained.
6. Recalculate entitlements.
7. Invalidate inherited authorization caches.
8. Attribute pending operational work correctly.
9. Write an immutable audit event.
10. Add integration and notification work to the outbox.
11. Commit.
12. Perform external mCards work asynchronously.

The database transaction must be idempotent so a retry cannot create two active agency relationships.

## Ownership of records after a transfer

The previous proposal to copy `agency_id` onto every distributor-owned table should be adjusted.

Use these rules:

### Agency-owned records

Keep `agency_id` because they belong to the agency independently:

- Agency applications.
- Agency landing pages.
- Agency members.
- Agency-level feature entitlements.
- Agency billing and integration settings.
- Agency moderation policies.

### Distributor-owned records

Store only `distributor_id` and infer the current agency through the active relationship:

- Card configuration.
- Distributor site and app configuration.
- Distributor team memberships.
- Cardholder enrollments.
- Campaigns, perks, and messages.
- Distributor audit history.

This avoids updating thousands of records during a transfer.

### Historical event records

Store both:

```text
distributor_id
attributed_agency_id
occurred_at
```

This applies to:

- Transactions.
- Message deliveries.
- Published versions.
- Exports.
- Balance adjustments.
- Integration events.

`attributed_agency_id` is immutable and identifies which agency governed the distributor when the event occurred. Otherwise moving a distributor would silently rewrite historical agency analytics.

## Historical visibility

A transfer needs an explicit history policy. A sensible default is:

- Source agency keeps read-only access to activity generated during its governance period.
- Source agency loses access to the distributor’s current operational configuration and new activity.
- Target agency gets current operational access.
- Target agency receives prior distributor history only if the transfer agreement permits it.
- Direct distributor members retain full distributor continuity.
- Platform administrators retain audited access.

This can be represented on the transfer:

```text
history_policy:
  source_retains_historical_access: true
  target_receives_full_history: true
  effective_at: timestamp
```

For sensitive member data, access should normally be based on current need rather than historical governance. For example, the source agency may retain aggregate financial reporting without continuing access to current cardholder PII.

## Entitlements during transfer

Entitlements require reconciliation because they may originate from the agency contract.

Classify each entitlement:

```text
source: platform | agency | distributor
transfer_behavior:
  retain
  revoke
  inherit_from_target
  requires_review
```

During transfer:

- Platform entitlements remain.
- Distributor-purchased entitlements remain, subject to contract rules.
- Source-agency entitlements end.
- Target-agency entitlements are applied.
- Features unavailable under the target agency should be disabled or marked `pending_resolution`, not silently deleted.
- A preflight report should block the transfer if disabling a feature would break published functionality.

Example:

```text
White-label app
Source Agency A: entitled
Target Agency B: not entitled

Transfer status: blocked
Resolution:
  - Target purchases entitlement
  - Platform grants exception
  - Distributor disables feature before transfer
```

## Other transfer considerations

Before approval, run a transfer preflight covering:

- Target agency status and capacity.
- Conflicting distributor slug or external identifiers.
- Feature and billing compatibility.
- Pending moderation submissions.
- Scheduled campaigns and messages.
- In-progress exports or balance operations.
- Pending agency-created invitations.
- mCards connection compatibility.
- Data residency or contractual restrictions.

During execution:

- Pause mutable external synchronization briefly.
- Drain or reassign queued jobs.
- Cancel pending approvals owned by the source agency.
- Re-submit unpublished content under the target agency’s moderation policy.
- Notify distributor owners and both agency teams.

## Revised route context

Avoid encoding ownership into distributor URLs. The current globally addressed distributor pattern is compatible with transfers:

```text
/networks/{distributorSlug}/admin
```

A more explicit future API can use stable UUIDs:

```text
/api/v1/organizations/{organizationId}
/api/v1/distributors/{distributorId}
```

The server resolves the current relationship. A distributor URL should not change merely because the parent agency changes.

Agency-specific views remain scoped:

```text
/api/v1/agencies/{partnerId}/distributors
```

That endpoint returns distributors governed by the agency at the requested time.

## Revised invariants

The database should enforce:

- A distributor has at most one active governing agency.
- A user has at most one active membership record per organization.
- A membership may have multiple compatible role templates if required.
- Direct distributor memberships do not depend on the governing relationship.
- Inherited access requires both an active agency membership and active governance relationship.
- Completed transfers cannot be edited.
- Historical event attribution cannot be changed.
- Organization deletion is archival, not cascading deletion.
- Moving a distributor never changes its organization ID.

This structure supports unlimited organization membership, safe distributor transfers, historical reporting, and clean tenant isolation without duplicating identities or rewriting distributor data.
