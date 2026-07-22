# Engagement, Campaigns, Journeys, and Delivery

## Status

- Status: Working architecture outline
- Primary sources: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md), [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define contact ingestion, consent, audience selection, one-time campaigns, automated journeys, offers, messages, schedules, and real provider delivery.

## Established decisions

- Campaigns and messages begin as local drafts.
- When a campaign type is published to mCards, one system becomes authoritative for the mutable published resource; it must not be independently edited in both systems.
- Contact imports, sends, and delivery processing are asynchronous, observable, and idempotent.
- Real delivery requires explicit consent, suppression, rate limiting, and provider-event reconciliation.
- Consent evidence is append-only; current send-time consent is a rebuildable projection and suppressions remain an independent deny check.
- Imported rows and batch outcomes remain durable and actionable rather than all-or-nothing.
- Journey templates initialize Distributor-owned configurations and do not silently overwrite customized instances.
- Offers/perks are versioned value propositions; campaigns pin the exact offer versions they promote and separately own audience, message, channel, and schedule.
- Public contact forms pin an immutable contact-flow version defining approved fields, consent, routing, and success behavior; submissions record that schema provenance.

## Capability groups

- Contact files, normalization, row validation, deduplication, source, and consent.
- Conversion funnel from contact to invitation, signup, active cardholder, and activity.
- Campaigns, offers, perks, audiences, content, scheduling, and cancellation.
- Welcome, activation, reminder, win-back, benefit, impact, loyalty, and expiry journeys.
- Email, SMS, and push delivery attempts, provider events, suppression, and reporting.

## Deep-dive work remaining

- Define contact identity and merge policy across imports, enrollments, and existing users.
- Define consent event actions/evidence, channel preferences, suppression precedence, expiry, and jurisdiction handling.
- Choose communication providers and normalize their delivery event contracts.
- Define audience snapshot versus dynamic resolution rules.
- Define schedule time zones, cancellation cutoff, retries, duplicate prevention, and quiet hours.
- Define retention, PII redaction, export, and transfer behavior for contacts and deliveries.
