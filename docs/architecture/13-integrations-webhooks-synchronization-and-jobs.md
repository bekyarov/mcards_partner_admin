# Integrations, Webhooks, Synchronization, and Jobs

## Status

- Status: Working architecture outline
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define provider boundaries and the reliable asynchronous mechanisms used for mCards, communications, domains, storage, search, publishing, and reconciliation.

## Established decisions

- Shared provider credentials never reach a browser.
- Partner Admin and mCards do not share an end-user authentication layer. Better Auth and local organization policy authorize the actor before a server-side adapter resolves mCards UUID mappings and uses the connection credential.
- Provider adapters translate transport contracts but do not make business authorization decisions.
- External mappings explicitly connect local stable IDs to provider IDs.
- Local database transactions write outbox jobs; workers perform external effects after commit.
- Jobs and webhook handlers are idempotent, retryable, observable, and dead-lettered when exhausted.
- Webhook events are authenticated, stored/deduplicated before processing, and replayable.
- Outbox, webhook, idempotency, and notification envelopes are bounded, schema-versioned, reference-oriented, and exclude secrets and unnecessary PII.
- Periodic reconciliation detects missed events and state drift.
- Domain provider DNS instructions are read from the provider rather than hardcoded.

## Initial integration families

- mCards Distributors API v1, Cards API v1, Currency API v2, and any separately contracted webhooks. Reviewed endpoints and gaps are cataloged in [mCards API and Data Requirements](../specs/mcards-api-and-data-requirements-2026-07-22.md).
- Transactional email, bulk email, SMS, and push.
- Vercel domain and certificate lifecycle.
- Object storage, asset delivery, and file scanning.
- Knowledge-base search where an external service is selected.
- Observability and product-analytics sinks.

## Job lifecycle

```text
pending → claimed → running → succeeded
                    └──────→ retry_scheduled → running
                    └──────→ dead_letter
```

## Deep-dive work remaining

- Select job runtime and define claim/lease, heartbeat, concurrency, ordering, and schedule semantics.
- Finalize registered payload schemas, outbox lease indexes, webhook normalization, mapping, sync-run, and dead-letter schemas.
- Define provider error taxonomy, retry budgets, circuit breakers, and degraded behavior.
- Define mCards OpenAPI contract tests, `Authorization` credential format/scopes/lifecycle, explicit environment base URLs, and external-ID mapping fixtures.
- Obtain a separate signed-webhook contract or document polling-only freshness and reconciliation limits; the reviewed UAT OpenAPI files do not include webhook operations.
- Define replay and reconciliation operator tools.
- Define secrets, rotation, provider environments, rate limits, and SLOs.
