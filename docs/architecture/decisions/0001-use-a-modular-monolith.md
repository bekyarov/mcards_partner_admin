# ADR 0001: Use a Modular Monolith

- Status: Accepted
- Date: July 16, 2026
- Source: [Backend Architecture](../../specs/backend-architecture-2026-07-15_11-13-12_EEST.md)

## Context

The product has many workflows but one codebase, one primary database, shared transactions, and a small set of external providers. Its immediate risks are tenancy, persistence, authorization, and synchronization rather than independently scaled services.

## Decision

Build one deployable application divided into enforceable business modules, with separately deployable workers where required. Modules own their state and expose explicit application APIs and events.

## Alternatives considered

- Microservices per business capability.
- A conventional layered application with one broad domain/service layer.

## Consequences

- Cross-capability transactions and development remain simpler.
- Module boundaries require import rules, ownership, and architecture tests.
- A module may be extracted later only when operational evidence justifies the cost.

