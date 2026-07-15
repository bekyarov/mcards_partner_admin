These scenarios change one important part of the design: a distributor should be an independent organization associated with a partner through a time-bound relationship—not a permanently nested record owned by one partner.

## Revised organization model

Use a unified organization model:

```text
organizations
  id
  type: partner | distributor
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

Partner-specific and distributor-specific data can live in extension tables:

```text
partner_profiles
  organization_id

distributor_profiles
  organization_id
  current_partner_id   // optional optimized pointer
  distributor_type
```

This gives every partner and distributor a stable identity. Moving a distributor changes its active `governs` relationship; it does not recreate the distributor or change its ID.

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
├── Partner A        → partner_admin
├── Partner B        → partner_analyst
├── Distributor X    → distributor_owner
├── Distributor Y    → distributor_marketer
└── Distributor Z    → distributor_analyst
```

Important behavior:

- Users have one identity and one login.
- Memberships are independent.
- A user can have direct memberships in any number of partners or distributors.
- Partner roles may grant inherited access to currently governed distributors.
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

The current partner/distributor switchers should be driven by these memberships rather than fixtures or local storage.

## Direct versus inherited access

Authorization should distinguish two sources:

### Direct access

The user has a membership in the distributor itself.

```text
Distributor X → distributor_operator
```

This access follows the distributor during a transfer.

### Inherited access

The user is a partner administrator and the partner currently governs the distributor.

```text
Partner A → partner_admin
Partner A governs Distributor X
Therefore user can administer Distributor X
```

When Distributor X moves to Partner B:

- Partner A’s inherited access ends.
- Partner B’s inherited access begins.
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
Access: inherited partner_admin through Partner A
Target: Distributor X
```

## Distributor transfer workflow

A transfer should be an explicit workflow, not a direct update to `partner_id`.

```text
distributor_transfers
  id
  distributor_id
  source_partner_id
  target_partner_id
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
5. Update the optimized `current_partner_id`, if retained.
6. Recalculate entitlements.
7. Invalidate inherited authorization caches.
8. Attribute pending operational work correctly.
9. Write an immutable audit event.
10. Add integration and notification work to the outbox.
11. Commit.
12. Perform external mCards work asynchronously.

The database transaction must be idempotent so a retry cannot create two active partner relationships.

## Ownership of records after a transfer

The previous proposal to copy `partner_id` onto every distributor-owned table should be adjusted.

Use these rules:

### Partner-owned records

Keep `partner_id` because they belong to the partner independently:

- Partner applications.
- Partner landing pages.
- Partner members.
- Partner-level feature entitlements.
- Partner billing and integration settings.
- Partner moderation policies.

### Distributor-owned records

Store only `distributor_id` and infer the current partner through the active relationship:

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
attributed_partner_id
occurred_at
```

This applies to:

- Transactions.
- Message deliveries.
- Published versions.
- Exports.
- Balance adjustments.
- Integration events.

`attributed_partner_id` is immutable and identifies which partner governed the distributor when the event occurred. Otherwise moving a distributor would silently rewrite historical partner analytics.

## Historical visibility

A transfer needs an explicit history policy. A sensible default is:

- Source partner keeps read-only access to activity generated during its governance period.
- Source partner loses access to the distributor’s current operational configuration and new activity.
- Target partner gets current operational access.
- Target partner receives prior distributor history only if the transfer agreement permits it.
- Direct distributor members retain full distributor continuity.
- Platform administrators retain audited access.

This can be represented on the transfer:

```text
history_policy:
  source_retains_historical_access: true
  target_receives_full_history: true
  effective_at: timestamp
```

For sensitive member data, access should normally be based on current need rather than historical governance. For example, the source partner may retain aggregate financial reporting without continuing access to current cardholder PII.

## Entitlements during transfer

Entitlements require reconciliation because they may originate from the partner contract.

Classify each entitlement:

```text
source: platform | partner | distributor
transfer_behavior:
  retain
  revoke
  inherit_from_target
  requires_review
```

During transfer:

- Platform entitlements remain.
- Distributor-purchased entitlements remain, subject to contract rules.
- Source-partner entitlements end.
- Target-partner entitlements are applied.
- Features unavailable under the target partner should be disabled or marked `pending_resolution`, not silently deleted.
- A preflight report should block the transfer if disabling a feature would break published functionality.

Example:

```text
White-label app
Source Partner A: entitled
Target Partner B: not entitled

Transfer status: blocked
Resolution:
  - Target purchases entitlement
  - Platform grants exception
  - Distributor disables feature before transfer
```

## Other transfer considerations

Before approval, run a transfer preflight covering:

- Target partner status and capacity.
- Conflicting distributor slug or external identifiers.
- Feature and billing compatibility.
- Pending moderation submissions.
- Scheduled campaigns and messages.
- In-progress exports or balance operations.
- Pending partner-created invitations.
- mCards connection compatibility.
- Data residency or contractual restrictions.

During execution:

- Pause mutable external synchronization briefly.
- Drain or reassign queued jobs.
- Cancel pending approvals owned by the source partner.
- Re-submit unpublished content under the target partner’s moderation policy.
- Notify distributor owners and both partner teams.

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

The server resolves the current relationship. A distributor URL should not change merely because the parent partner changes.

Partner-specific views remain scoped:

```text
/api/v1/partners/{partnerId}/distributors
```

That endpoint returns distributors governed by the partner at the requested time.

## Revised invariants

The database should enforce:

- A distributor has at most one active governing partner.
- A user has at most one active membership record per organization.
- A membership may have multiple compatible role templates if required.
- Direct distributor memberships do not depend on the governing relationship.
- Inherited access requires both an active partner membership and active governance relationship.
- Completed transfers cannot be edited.
- Historical event attribution cannot be changed.
- Organization deletion is archival, not cascading deletion.
- Moving a distributor never changes its organization ID.

This structure supports unlimited organization membership, safe distributor transfers, historical reporting, and clean tenant isolation without duplicating identities or rewriting distributor data.
