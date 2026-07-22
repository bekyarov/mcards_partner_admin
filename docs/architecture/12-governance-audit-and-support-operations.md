# Governance, Audit, and Support Operations

## Status

- Status: Working architecture outline
- Primary sources: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md), [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Batch Invitations](../specs/batch-organization-user-invitations-2026-07-15.md)

## Purpose

Define cross-capability governance, immutable audit, access administration, batch invitations, support diagnostics, and audited platform intervention.

## Established decisions

- Audit records preserve actor, organization, target, action, request, and direct/inherited access path.
- Sensitive operations always produce audit events.
- Audit writes needed for a business invariant occur in the same database transaction through an append-only audit API; secondary projections may consume events later.
- Moderation decisions compare a fixed submitted revision with the current/published value and record reviewer context.
- Batch invitations use preflight, explicit row decisions, database uniqueness, idempotent submission, per-row durable results, and asynchronous delivery.
- Existing memberships are not modified silently; pending invitations require an explicit skip, resend, or replace decision.
- Support access is least-privilege, time-limited when elevated, and audited.

## Owned capabilities

- Audit event append and investigation projections.
- Cross-module moderation work queue and review coordination.
- Organization user-management views, access reviews, and batch operations.
- Support cases, diagnostic views, correlation, and platform override records.

## Deep-dive work remaining

- Define canonical audit envelope, event taxonomy, before/after redaction, and retention.
- Define moderation ownership split between source modules and the central work queue.
- Finalize batch-invitation privilege, replacement, expiry, invalid-scope, and retention choices.
- Define support roles, elevation approval, expiry, break-glass, and session recording.
- Define diagnostic projections for jobs, mappings, domains, publishing, sync, and access.
- Define audit/search scale, export, and tamper-evidence controls.

