# Program Configuration, Entitlements, and Moderation

## Status

- Status: Working architecture outline
- Primary sources: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md), [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Transfer Specification](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

## Purpose

Define Distributor branding, card, app composition, features, benefits, custom currency settings, entitlements, publication, and Partner moderation.

## Established decisions

- PostgreSQL owns local configuration drafts, versions, entitlements, moderation, and publication history.
- A Distributor can enable only features granted by active platform, Partner, or Distributor entitlements.
- Every entitlement declares its source and transfer behavior: retain, revoke, inherit from target, or requires review.
- Incompatible transfer-time features are disabled or marked pending resolution; they are never silently deleted.
- Customer-facing configuration uses drafts and published projections rather than direct UI-state reads.
- Draft editing may remain Distributor-controlled while publication is direct or Partner-moderated according to policy.
- Publishing, balance-sensitive configuration, role changes, suspension, and exports are audited.
- Brand, card-product, app, benefit-program, and currency configuration share a closed typed root/draft/version persistence pattern; each type retains its own domain schema and policies.
- Entitlement grants preserve provenance. Effective allow/deny state, contributing sources, and query-critical limits are rebuildable projections.
- Benefit-program configuration owns evergreen reward/eligibility policy; engagement owns publishable time- or merchant-scoped offers/perks and campaigns.

## Capability groups

- Brand identity and vertical terminology.
- Card product design, terms, and publication.
- App configuration and entitled module selection.
- Benefits, rewards, perks, cashback, loyalty, eligibility, and merchant targeting.
- Custom currency naming, earn rates, welcome bonus, boosts, and display rules.
- Launch readiness, activation, suspension, and policy locks.
- Moderation submissions, comparisons, decisions, and resubmission.

## Deep-dive work remaining

- Define each configuration document contract and the cross-configuration compatibility rules.
- Define entitlement precedence, deny semantics, limit merging, validity, algorithm versioning, and transfer-time resolution.
- Define publish ordering so public site, signup, and app projections are consistent.
- Define moderation policy inheritance and submitted-revision immutability.
- Define mCards publication/mapping rules for each supported resource.
- Define transfer preflight rules for every entitlement and published feature.
