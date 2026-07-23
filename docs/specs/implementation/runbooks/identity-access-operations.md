# Identity Access Operations

## Scope and ownership

This runbook covers invitation delivery, access-review cycles, and support
elevation. The platform operations owner is the first responder. Security owns
suspected unauthorized grants, audit-integrity failures, or elevation abuse.
Application support may inspect only the diagnostics exposed by its local
platform role.

Local PostgreSQL records are authoritative. mCards identities, credentials,
roles, and organization relationships must never be used to repair access.

## Correlation and safe diagnostics

Use the request correlation ID to locate the append-only audit event and its
target. Audit events contain actor, selected organization, access path, target,
action, before/after metadata, and outcome context. Never log or copy an
invitation token, token hash, session token, password-reset token, or provider
credential.

For invitation incidents, inspect the invitation status and token version, then
the latest `identity.invitation.deliver` outbox job and its attempt history.
The batch-history API exposes delivery state, attempt count, bounded error code,
and retry eligibility without token material.

For access-review incidents, inspect the review status, due date, immutable
membership snapshots, item decisions, decision reasons, and audit events.
`revoke_requested` and `change_requested` are evidence-bearing follow-up
requests; apply the actual membership change through the normal membership
command and confirm it in a subsequent review.

For support incidents, inspect requester, target organization, bounded profile,
approver, approval/revocation timestamps, and expiry. Re-resolve authorization
for every request; an old browser session is not evidence of current elevation.

## Invitation recovery

1. Confirm the invitation is still pending and has not expired, been revoked,
   accepted, or superseded.
2. Confirm the current role and Distributor scope remain assignable by the
   operator. Do not widen either to make a retry succeed.
3. If delivery is pending or processing with a valid lease, allow the worker to
   finish. If the lease expired, normal lease recovery may claim it.
4. If delivery is dead-lettered and the invitation remains valid, use the batch
   retry or resend command. Both rotate/re-materialize token material from the
   server-side key and enqueue an idempotent delivery job.
5. If the invitation expired, maintenance marks it expired and cancels remaining
   delivery work. Issue a new invitation; do not revive the old record.
6. Confirm one delivery job for the current token version and one command audit
   event. A timeout after submission is retried with the same idempotency key.

## Access-review recovery and escalation

Only one open review is allowed per organization. Overdue open reviews are
shown as escalated. Contact the organization owner, retain the existing review,
and complete every pending item. Do not delete or recreate a review to hide an
overdue period. Completion evidence is the review summary, decided items, actor
and timestamps, and corresponding audit events.

## Support-elevation recovery

Elevation is limited to the predefined `read_only` and `user_support` profiles,
15–240 minutes, one target organization, and a separate approver. Self-approval,
arbitrary permissions, and overlapping active elevation are prohibited.

If access is no longer required, revoke it immediately. Expiry and revocation
take effect on the next authorization evaluation even if the browser session
remains valid. If apparently elevated access persists, stop the affected
request, preserve its correlation ID, verify the selected organization, and
escalate to Security. Never extend an approved record or edit its permission
snapshot; request and approve a new elevation.

## Closure evidence

Close an incident only after recording:

- affected organization and safe target identifiers;
- correlation and idempotency keys;
- final local lifecycle state;
- relevant outbox attempt outcomes;
- audit-event identifiers;
- authorization read-back after expiry or revocation;
- customer/support communication, if any;
- follow-up defect or control change.
