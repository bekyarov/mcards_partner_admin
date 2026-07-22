# Deployment, Environments, and CI/CD

## Status

- Status: Working architecture outline
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md), [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md)

## Purpose

Define local, preview, staging, and production topology; configuration; secrets; database migrations; workers; feature flags; release automation; and rollback.

## Established decisions

- Keep one Next.js deployment and one public-site rendering implementation for all tenants.
- Custom domains attach to that deployment through a provider abstraction.
- Application and workers share versioned module contracts and database migrations.
- Database migrations are ordered, reviewed, repeatable, and verified before application code depends on them.
- Rollout uses organization-level feature flags and staged cohorts.
- Production removes authentication bypass, fixture fallback, simulated verification, and unknown-tenant synthesis.

## Environment model

- Local: deterministic seed tenants and provider fakes by default.
- Preview: isolated application build; database/provider strategy must avoid production data and unintended external effects.
- Staging: production-like infrastructure and sandbox provider accounts.
- Production: least-privilege secrets, monitored migrations, workers, domains, backups, and audited operations.

## Deep-dive work remaining

- Select hosting and job runtime topology, regions, scaling, and network boundaries.
- Define environment variable schema, secret ownership, rotation, and validation.
- Define CI stages for lint, type-check, tests, migration checks, security scans, and build.
- Define expand/migrate/contract database deployment and rollback procedures.
- Define worker deployment compatibility with application versions and event schemas.
- Define feature-flag lifecycle, canary cohorts, rollback automation, and release evidence.

