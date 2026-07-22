# Testing, Quality, and Release Gates

## Status

- Status: Working architecture outline
- Primary sources: [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md), [Site Builder Specification](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md), [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)

## Purpose

Define automated and manual verification, test ownership, fixtures, environments, and the gates required before a capability or release is considered complete.

## Current baseline

The repository has type-check, lint, and build commands but no test command or automated test suite. Test foundations are therefore Phase 0 work rather than a later hardening task.

## Required test layers

- Unit tests for domain policies, normalization, permissions, state transitions, document migrations, and metric formulas.
- Integration tests for repositories, transactions, constraints, tenant isolation, idempotency, outbox behavior, and provider adapters.
- Contract tests for mCards and other providers, API DTOs, events, and webhooks.
- End-to-end tests for application approval, invitation, configuration, publishing, enrollment, issuance, engagement, reporting, and transfer.
- Visual/accessibility tests for builder sections, portals, public sites, and mobile cardholder experiences.
- Performance, migration, recovery, and failure-injection tests.

## Mandatory release gates

- Cross-tenant denial matrix passes.
- Forward and rollback migrations are verified with representative data.
- Critical workflows pass in production-like infrastructure.
- Provider retries do not duplicate external effects.
- Accessibility and supported-device criteria pass.
- Observability, runbooks, feature flags, and rollback criteria exist.
- Security findings are closed or explicitly accepted.

## Deep-dive work remaining

- Select test frameworks and define package scripts and CI parallelization.
- Define test database lifecycle, factories, deterministic clock/IDs, and provider fakes.
- Define contract-recording policy without leaking secrets or PII.
- Define critical-path browser matrix and flake policy.
- Define code coverage as a diagnostic rather than the sole quality target.
- Define ownership and evidence required at each phase exit gate.

