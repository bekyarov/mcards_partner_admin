# API, Application Services, and Contracts

## Status

- Status: Working architecture outline
- Primary source: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md)
- Supporting sources: [Batch Invitations](../specs/batch-organization-user-invitations-2026-07-15.md), [Site Builder Specification](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)

## Purpose

Define how HTTP, server-rendered routes, commands, queries, application services, transactions, validation, errors, concurrency, and compatibility work.

## Established decisions

- Route handlers and server components call application services; they do not implement persistence or authorization policy.
- Every protected operation obtains a request context and authorizes before invoking the state transition.
- Repositories enforce tenant scope again through mandatory filters.
- Commands own state changes and transaction boundaries; queries return purpose-built projections.
- External calls occur after commit through retryable jobs when they are not required to validate the local transaction.
- Retriable mutations use idempotency keys.
- Zod schemas validate untrusted input and shared contracts.
- Optimistic revisions prevent stale drafts from silently overwriting newer state.

## Initial HTTP conventions

- Version production domain APIs under `/api/v1`.
- Use stable organization and resource IDs in APIs even when pages use slugs.
- Return structured error codes, safe messages, correlation IDs, and field-level validation details.
- Use cursor or stable-key pagination for high-volume ledgers and deliveries.
- Distinguish expected conflicts from unexpected failures.
- Make preflight responses explanatory; reauthorize and revalidate on submit.

## Deep-dive work remaining

- Define the common response/error envelope and status-code mapping.
- Define command/query handler interfaces and dependency construction.
- Define transaction helper and after-commit/outbox semantics.
- Define idempotency storage, expiry, replay response, and conflict behavior.
- Define API deprecation, contract testing, webhook versioning, and rate-limit headers.
- Define server action versus route-handler usage in the frontend.
