# System Context and Architecture Overview

## Status

- Status: Working architecture outline
- Scope: Whole production system
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md), [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md)

## Purpose

Describe the system as a whole before decomposing it into modules. This is the entry point for engineers, product staff, operators, and reviewers.

## Established decisions

- Build a tenant-aware modular monolith around Next.js, PostgreSQL, Drizzle, and Better Auth.
- Model Agencies and Distributors as stable organizations connected by time-bound governance relationships.
- Use PostgreSQL for product configuration and workflow state; use mCards for issued-card operations, balances, and settled activity.
- Keep Partner Admin identity, users, organizations, sessions, and authorization local. mCards is reached only through server-side integration credentials and explicit external-ID mappings.
- Perform external effects asynchronously through adapters, an outbox, idempotent jobs, webhooks, and reconciliation.
- Render public sites from immutable published versions, never mutable drafts.

## System context

```text
Prospects ───────┐
Agency users ──┼──> Partner Admin web application ──> PostgreSQL
Distributor users┤              │                         Object storage
Cardholders ────┘               │                         Job runtime
                                ├──> mCards Distributors v1, Cards v1, and Currency v2 APIs
                                ├──> Email, SMS, and push providers
                                ├──> Domain/TLS provider
                                └──> Help/search and observability services
```

## Primary experiences

1. Agency public acquisition and Distributor application.
2. Partner Admin portfolio, governance, moderation, reporting, and access management.
3. Distributor Admin launch, configuration, publishing, audience, and operations.
4. Distributor public site and cardholder enrollment.
5. Cardholder app and supported digital-card operations.
6. Platform support, diagnostics, and audited administrative intervention.

## Architecture containers

- Next.js web application and API adapters.
- Business modules in one deployable application boundary.
- PostgreSQL and object storage.
- Background workers and schedules.
- External provider adapters.
- Public-site rendering and domain resolution.
- Observability, help content, and support tooling.

## Critical end-to-end flows

- Application → review → approval → Distributor organization → owner invitation.
- Distributor draft configuration → moderation where required → publication.
- Public signup → verification → enrollment → mCards issuance → cardholder app.
- Contact import → consented audience → scheduled delivery → provider events.
- mCards polling/reconciliation and future contracted webhooks → local ledger facts → aggregates → scoped reporting.
- Transfer preflight → approvals → atomic governance change → asynchronous reconciliation.

## Deep-dive work remaining

- Add C4-style context and container diagrams with trust boundaries.
- Define production deployment topology and worker runtime.
- Add data-classification annotations to major flows.
- Add the canonical glossary and system-level SLO summary.
- Link every container and flow to its owning architecture document.
