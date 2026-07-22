# Architecture Principles and Module Boundaries

## Status

- Status: Working architecture outline
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define how the modular monolith is divided, how dependencies flow, and what rules prevent it from degrading into tightly coupled route, component, and database code.

## Established decisions

- Keep one application and database while the principal challenge is tenancy, persistence, authorization, and synchronization rather than independent service scaling.
- Organize business code by capability, not by technical type or screen.
- Keep Next.js routes thin; business state transitions live in application services.
- Keep domain rules independent of React, Next.js, Drizzle, and provider SDKs.
- Access other modules only through a public module API or versioned contract.
- Let the application service that owns a state transition own its transaction.
- Use events for asynchronous side effects and projections, not to hide an avoidable synchronous dependency.

## Module categories

- Business modules own state and behavior: organizations, access, onboarding, configuration, sites, cardholders, engagement, ledger, governance, and education.
- Platform packages provide technical mechanisms: database, HTTP, auth plumbing, jobs, security, observability, clock, IDs, and configuration.
- Integrations translate provider contracts: mCards, communications, domains, storage, and search.
- Route and worker entrypoints compose module APIs.

## Dependency rules

```text
routes/workers → module API → application → domain/ports
                                      ↑
                    infrastructure/adapters → platform/providers
```

- No business policy in `app/`, `platform/`, or provider adapters.
- No raw cross-module table writes.
- No unscoped protected repository method.
- No shared `utils` bucket for domain behavior.
- Read projections may join stable identifiers across modules, but their ownership and freshness must be explicit.
- Cross-module transactions are permitted only for a documented invariant and are orchestrated by one owning application service.

## Enforcement

- Public `index.ts` entrypoints and package import aliases.
- ESLint restricted-import rules.
- Architecture tests that detect forbidden paths and cycles.
- Code-owner review for module contracts and cross-module schema changes.
- ADR required when creating, merging, or splitting a module.

## Deep-dive work remaining

- Define the exact public API for each module.
- Classify synchronous dependencies versus events and projections.
- Define transaction rules for provisioning, publishing, issuance, and transfers.
- Define event envelope, versioning, compatibility, and replay rules.
- Establish measurable thresholds for considering a future service extraction.

