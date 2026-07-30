# Implementation Runbooks

Every enabled provider command and every critical asynchronous workflow must have a specific recovery runbook before rollout.

## Required contents

1. capability, owner, and escalation path;
2. symptoms, alerts, dashboards, and correlation identifiers;
3. data and permissions an operator may inspect;
4. safe diagnostic reads;
5. retry classification and conditions;
6. idempotency and duplicate checks;
7. authoritative read-back and reconciliation;
8. ambiguous-outcome procedure;
9. feature-flag stop procedure;
10. compensation or manual completion path;
11. customer/support communication;
12. evidence required to close the incident.

## Baseline runbooks

- [Provider degraded mode](provider-degraded-mode.md)
- [Ambiguous provider command](ambiguous-provider-command.md)
- [Identity access operations](identity-access-operations.md)
- [Distributor governance transfer](distributor-governance-transfer.md)
- [mCards connections, mappings, and jobs](mcards-connections-mappings-and-jobs.md)
- [Amber production operations](amber-production-operations.md)
- [mCards read adapters](mcards-read-adapters.md)
- [Cards and Payment reads](cards-payment-reads.md)
- [Activity, Currency, and round-up reads](activity-currency-roundup-reads.md)
- [Provider distribution and Webhook diagnostics](provider-distribution-and-webhook-diagnostics.md)
- [Provider sync, reconciliation, metrics, and exports](provider-sync-reconciliation-and-exports.md)
- [Lyra production operations](lyra-production-operations.md)
- [Configuration, moderation, and publication](configuration-moderation-and-publication.md)
- [Distributor styling, feature bundles, and assets](distributor-styling-features-and-assets.md)
- [Admin feature, asset, distribution, and syndication operations](admin-feature-assets-distribution-and-syndication.md)
- [Marketer assignment chain](marketer-assignment-chain.md)
- [Cardholder and currency-restriction controls](cardholder-and-restriction-controls.md)
- [Webhook, round-up, and Mensa closure](webhook-roundup-and-mensa-closure.md)
- [Norma Sites publication, assets, and domains](norma-sites-publication-assets-and-domains.md)

Capability-specific runbooks are added by the phase that enables the capability.
