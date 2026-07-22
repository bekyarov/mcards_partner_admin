# Security, Privacy, and Abuse Prevention

## Status

- Status: Working architecture outline
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Batch Invitations](../specs/batch-organization-user-invitations-2026-07-15.md), [Custom Domains](../specs/custom-domains-public-sites-2026-07-15_12-32-39_EEST.md), [Site Builder Specification](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md)

## Purpose

Consolidate system-wide security, tenant isolation, privacy, consent, abuse prevention, secret handling, and verification requirements.

## Immediate inherited priorities

- Remove or lock down `/api/mcards/auth`; never expose a shared upstream token.
- Authenticate and authorize every mCards and production domain route.
- Enforce mCards JWT signature, accepted issuer, audience, expiry, and required claims.
- Remove full JWT-claim and sensitive identity logging.
- Replace global role checks with membership and governance policies.
- Add schema validation, request IDs, rate limits, duplicate protection, CSRF/origin controls, and structured audit.
- Make production authentication bypass impossible.

## Security boundaries

- Identity/session boundary.
- Organization and Distributor tenant boundary.
- Public versus authenticated and unpublished content.
- Browser versus server credentials.
- Application versus external providers.
- PII, financial facts, exports, assets, and support elevation.

## Baseline controls

- Deny-by-default authorization and mandatory tenant repository filters.
- Secure cookies, origin checks, CSP, safe redirects, and explicit CORS.
- Input normalization, file limits/scanning, rich-text sanitization, and URL protocol validation.
- Consent evidence, suppression, least-privilege exports, encryption, and retention.
- Secret manager ownership, rotation, and no secrets in logs or client bundles.
- Abuse limits by actor, organization, IP, resource, and delivery channel.
- Exact-host custom-domain resolution and takeover protection.

## Deep-dive work remaining

- Produce threat models and abuse cases for every critical flow.
- Define PII/data classifications and control requirements.
- Define MFA and step-up rules for owners, balance operations, exports, transfers, and support elevation.
- Define encryption/key management, security headers, dependency policy, and vulnerability response.
- Define privacy requests, deletion, retention, legal holds, and regional requirements.
- Define penetration-test scope and security release gates.

