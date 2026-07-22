# Education, Help, and Product Guidance

## Status

- Status: Working architecture outline
- Canonical source: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md)
- Related source: [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define role-aware onboarding, contextual education, searchable help, article lifecycle, feedback, learning analytics, and support handoff as a production product capability.

## Established decisions

- Product guidance is embedded through page descriptions, step progress, previews, status language, validation, empty states, locked states, and role-aware controls.
- The PRD defines five guided modules: network model, Distributor provisioning, launch completion, cardholder acquisition, and operation/governance.
- The initial knowledge base has six clusters: access; applications/launch; brand/card/site/app; benefits/currency/growth; cardholders/activity/reporting; governance/integrations.
- Help claims must reflect the actual production boundary and must not describe prototype or unavailable external capabilities as live.
- Support diagnostics complement help content for failures that users cannot self-resolve.

## Content architecture

- Versioned article source with owner, audience, capability, role, vertical applicability, status, review date, and related routes.
- Contextual help registry mapping stable capability/route identifiers to articles and tours.
- Search index containing only published support content.
- Feedback, no-result, completion, and escalation events without unnecessary PII.

## Deep-dive work remaining

- Decide repository-native versus hosted help platform and search provider.
- Define content schema, authoring, review, localization readiness, publishing, and rollback.
- Define contextual-help API/component contract and role/vertical resolution.
- Define onboarding progress ownership and completion rules.
- Define help analytics, success metrics, privacy, and support escalation.
- Map every production capability to an article, contextual state, and runbook owner.

