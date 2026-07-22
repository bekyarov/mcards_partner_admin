# ADR 0006: Use a Transactional Outbox and Idempotent Workers

- Status: Accepted
- Date: July 16, 2026
- Sources: [Backend Architecture](../../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Batch Invitations](../../specs/batch-organization-user-invitations-2026-07-15.md)

## Context

Provisioning, invitations, issuance, delivery, publishing, domain operations, and synchronization combine durable local changes with unreliable external effects.

## Decision

Commit local state and an outbox job in one database transaction. Workers claim and execute jobs with idempotency keys, retries, backoff, durable results, dead letters, and reconciliation.

## Alternatives considered

- Call providers inside the database transaction.
- Fire-and-forget work after returning from a request.

## Consequences

- Local state cannot be lost merely because a provider is unavailable.
- Work may be eventually consistent and UI must show durable status.
- Worker leasing, ordering, replay, monitoring, and operator tooling are required.

