# Observability, Reliability, and Disaster Recovery

## Status

- Status: Working architecture outline
- Primary sources: [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md), [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md), [Site Builder Specification](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)

## Purpose

Define how the system is measured, diagnosed, kept available, recovered, and operated when local or provider failures occur.

## Established decisions

- Logs use correlation identifiers and must not contain secrets, tokens, unpublished content, or unnecessary PII.
- Jobs, webhooks, sync runs, publishing, domains, imports, issuance, and delivery expose durable status and operator diagnostics.
- External synchronization uses retries, dead letters, reconciliation, and explicit degraded modes.
- Publishing and domain routing fail closed: a failed publish preserves the previous version, and an unverified hostname serves no tenant content.
- Production readiness includes backup restore, job recovery, external-provider failure exercises, alerts, runbooks, and on-call ownership.

## Observability model

- Structured logs with request, actor, organization, resource, job, provider, and trace identifiers.
- Metrics for traffic, latency, errors, saturation, business workflow health, queue lag, sync freshness, and reconciliation drift.
- Traces across request, database transaction, outbox, worker, and provider call.
- Audit records for accountability; operational telemetry for diagnosis. They are related but not interchangeable.

## Deep-dive work remaining

- Define SLOs and error budgets for auth, APIs, jobs, publishing, public sites, domains, enrollment, issuance, sync, and delivery.
- Define metric names, dimensions, cardinality limits, sampling, and retention.
- Define alert severity, routing, escalation, maintenance, and runbook linkage.
- Define PostgreSQL/object-storage backup, RPO, RTO, restore verification, and regional recovery.
- Define capacity assumptions, load shedding, provider outage behavior, and status communication.
- Define support-facing health and freshness indicators.

