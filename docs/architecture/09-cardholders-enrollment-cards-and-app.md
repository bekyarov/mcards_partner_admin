# Cardholders, Enrollment, Cards, and App

## Status

- Status: Working architecture outline
- Primary sources: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md), [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define the end-user lifecycle from Distributor public signup through verification, enrollment, mCards issuance, authentication, cardholder app access, and Distributor support.

## Established decisions

- Separate a person or identity from their enrollment in a Distributor program and from an externally issued card instance.
- PostgreSQL owns enrollment workflow, verification state, consent, local support state, and external mappings.
- Enrollment consent evidence is append-only; withdrawals and corrections create events and current consent is a rebuildable projection.
- Public signup behavior is an immutable flow-version contract; the resulting enrollment records the flow and published site version that acquired it.
- mCards owns issued-card operational status, balances, and settled activity.
- Issuance is asynchronous and idempotent; retries cannot issue duplicate cards.
- A cardholder sees only enrollments and operational facts connected to their identity.
- Distributor support access is organization-scoped, PII-aware, and audited.
- KYC, bank-account opening, physical fulfillment, wallet tokenization, settlement, disputes, fraud, and chargebacks remain outside the current product scope.

## Core states

```text
Enrollment: invited → pending_verification → active → suspended
Issuance: requested → provisioning → issued | failed
Verification: pending → verified | expired | locked
```

## Deep-dive work remaining

- Define identity matching, duplicate enrollment, re-entry, and account-linking policy.
- Choose verification provider and define resend, expiry, attempt, abuse, and recovery rules.
- Define issuance command, mCards mapping, reconciliation, and operator retry behavior.
- Define cardholder session and organization/program selection for multiple enrollments.
- Define public-safe card/app projection, balance freshness, and degraded experience.
- Define cardholder PII masking, export, suspension, deletion, and retention rules.
