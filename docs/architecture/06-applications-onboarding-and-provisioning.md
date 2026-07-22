# Applications, Onboarding, and Provisioning

## Status

- Status: Working architecture outline
- Primary sources: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md), [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define the first complete production slice from an anonymous Distributor application through Partner review, Distributor provisioning, owner invitation, and launch readiness.

## Established decisions

- Applications are Partner-owned records and remain with the originating Partner after a later Distributor transfer.
- Application and Distributor lifecycle changes use explicit state transitions.
- Approving an application is one idempotent database transaction that records approval, creates the Distributor and governance relationship, establishes baseline entitlement grants/configuration roots, creates the owner invitation, writes audit events, and queues external work.
- External provisioning and email delivery occur after commit through the outbox.
- The five-step Identity, Card, Features, Benefits, and Review workflow is a durable resumable draft rather than browser state.
- Launch checklist state is derived from persisted readiness rules.

## Core states

```text
Application: submitted → under_review → approved | rejected
Distributor: draft → pending_review → provisioning → invited → active → suspended
Invitation: pending → accepted | revoked | expired
```

## Owned data

- Applications, application status history, review notes, and applicant consent.
- Provisioning drafts, readiness results, and launch lifecycle.
- Approval orchestration and its idempotency record.
- References to the created organization, governance relationship, configurations, entitlement grants, and invitation.

## Deep-dive work remaining

- Reconcile PRD pipeline labels with canonical states and allowed transitions.
- Define duplicate application and existing-organization resolution.
- Define anonymous abuse controls, applicant authentication, and request-more-information flow.
- Specify approval command inputs, transaction sequence, emitted events, and compensation paths.
- Define provisioning job diagnostics, retries, and operator intervention.
- Define acceptance tests for two-browser durability and tenant isolation.
