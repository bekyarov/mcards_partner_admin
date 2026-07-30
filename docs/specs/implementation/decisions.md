# Implementation Decision Register

## Status meanings

| Status | Meaning |
|---|---|
| Approved | Explicitly established by the current scope or implementation goal |
| Defaulted | Safe implementation default used until an owner approves a different policy |
| Contract-gated | Provider evidence is required before enablement |
| Business-gated | Product, legal, accounting, or compliance approval is required |

Decisions are append-only in intent. When a status changes, preserve the former decision and add the superseding evidence.

| ID | Decision | Status | Current rule | Consuming phase / owner |
|---|---|---|---|---|
| D01 | July 23 architecture-aligned scope is the implementation baseline | Approved | Implement the new cumulative scope; older scopes are historical references | P00 / product |
| D02 | Amber includes complete local governance, transfers, access reviews, and support foundations | Approved | Do not defer local authority behind provider features | A01–A07 / architecture |
| D03 | Local role catalog and assignment ceilings | Defaulted | Use the committed authorization catalog and deny any grant beyond the assigning actor; audit and formalize in A03 | A03 / security and product |
| D04 | Local Agency to mCards Marketer relationship | Contract-gated | Require explicit connection-scoped operator mapping and provider evidence; never infer it from names or visibility | L05, M04 / mCards and platform operations |
| D05 | Agency execution of Admin/Marketer/Distributor writes | Defaulted | Agency users may request or moderate; platform-only execution until explicitly approved per command family | M03–M04 / product and security |
| D06 | Credential format, scopes, rotation, limits, timeouts, request IDs, environments, and deprecation | Contract-gated | UAT reads only after safe connection validation; writes stay disabled until operation requirements are known | A06, L01 / mCards |
| D07 | Distributor/card/currency/gateway relationships and primary-card cardinality | Defaulted | Validate every relationship through mapped parents; support multiple cards and do not invent a unique primary card | A06, L02–L04 / product and mCards |
| D08 | Dashboard/stat formulas, currency treatment, windows, and freshness | Business-gated | Show source-labeled facts and freshness; do not present undeclared calculations as KPIs | L02, L07 / product and finance |
| D09 | Bounded local transaction mirror and export completeness | Approved | Implement bounded polling/reconciliation and display coverage; never claim provider-global completeness | L06 / architecture and product |
| D10 | Signed webhook delivery | Contract-gated | CRUD and discovery may proceed; event consumption remains disabled | L05, M06, N07 / mCards |
| D11 | Feature distribution/assignment mode vocabularies and selected cards | Contract-gated | Reads and local intent may proceed; mutation waits for confirmed vocabulary and card behavior | M03–M04 / mCards |
| D12 | Cardholder profile and card-status self-service | Defaulted | Guarded platform/support controls only; cardholder self-service remains disabled until approved | M05, N08 / product, privacy, support |
| D13 | Currency restriction precedence and composition | Business-gated | Do not publish restriction mutations until precedence and conflict behavior are approved | M05 / product and finance |
| D14 | Round-up accounting, fees, caps, permissions, and audit | Business-gated | Reads only; all settings/configuration writes remain disabled | M06, N09 / finance and mCards |
| D15 | Campaign-item schema, `send_card`, duplication, and reconciliation | Contract-gated | Local campaigns and safe status changes may proceed; recipient creation and send-card remain disabled | N06, N09 / mCards and product |
| D16 | Payment-account onboarding, privacy, webhooks, state, and closure | Contract-gated | Read-only account projections; create/update remain disabled until the complete lifecycle is approved | N08–N09 / mCards, privacy, support |
| D17 | Norma acquisition lane | Approved | Manual provider provisioning is the launch baseline; optional lanes may be added independently after their gates close | N01, N09 / product |
| D18 | Direct issuance, fulfillment, balance mutation, and payment-event financial behavior | Approved | Disabled and absent from ordinary UI until dedicated financial/compliance releases are approved | N09 and post-Mensa / compliance and finance |
| D19 | Card Distribution and Billing Entity APIs | Approved | Exception-only; require a documented modern-contract gap and production-host approval | Separate approval / architecture |
| D20 | Capability classes, release gates, cohorts, support ownership, and product claims | Approved | Apply Core, Guarded, Contract-gated, External-provider, and Unsupported honestly; every enabled command needs a stop condition and runbook | Every phase / release owner |
| ND01 | Norma public platform route identity | Defaulted | Use the globally reserved `/networks/{slug}` claim as the canonical platform origin; old claims become audited redirects and page paths remain bundle-relative | NS00, NS05, NS07 / architecture and product |
| ND02 | Norma custom-domain provider | Defaulted | Use Vercel project-domain APIs behind a provider port; route only after exact ownership verification and TLS readiness, and preserve provider-returned DNS instructions | NS00, NS08 / platform operations |
| ND03 | Public editorial authority | Approved | Public requests load only the current immutable compiled bundle; no public path may read a draft, preset, fixture, local storage, or unresolved private resource | NS00, NS04–NS09 / security and architecture |
| ND04 | Exact preview and moderation identity | Approved | Preview grants embed the exact saved draft snapshot; Distributor review submissions embed the exact submitted snapshot; later edits cannot change either payload | NS04, NS06 / product and security |
