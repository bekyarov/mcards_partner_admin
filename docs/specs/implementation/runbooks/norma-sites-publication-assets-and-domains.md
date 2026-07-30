# Norma Sites Publication, Assets, and Domains

## Scope and owners

This runbook covers durable site drafts, preview grants, immutable publication,
public-route resolution, private asset processing, cache invalidation,
moderation notifications, and custom-domain reconciliation.

- Product owner: Partner Admin / Norma Sites
- Runtime owner: application platform
- Domain provider: the configured `SiteDomainProvider` (Vercel in production)
- Storage and scanner owners: the configured private object-storage and malware
  scanning adapters

## Safe identifiers

Use the request correlation ID, site ID, version ID, route-claim ID, domain ID,
asset ID, and outbox job ID. Never copy preview tokens, signed upload URLs,
storage credentials, raw form payloads, or private object keys into tickets or
logs.

## Public site unavailable

0. Confirm `NORMA_SITES_PUBLIC_ROLLOUT` is intentionally `all` or
   `organization_allowlist`, and that the owner organization is in the exact
   allowlist when canary mode is used. Set the rollout to `off` for an
   immediate fail-closed public-runtime stop.
1. Resolve the exact incoming hostname or `/networks/{slug}` claim in
   PostgreSQL.
2. Confirm the site is `active`, the claim/domain is active, and
   `published_version_id` references a supported immutable bundle.
3. Inspect `sites.publication.invalidate` jobs for the site.
4. Retry only a pending/dead-letter cache invalidation job. Cache failure must
   not move the public pointer or expose the draft.
5. If the bundle is unsupported or corrupt, suspend resolution and republish a
   supported prior version through rollback-by-republication. Never point the
   site directly at an older row.

## Publication or moderation failure

1. Use the request ID to inspect the audit event and idempotency record.
2. Confirm the submitted/draft revision, policy ID, referenced package/content
   versions, clean asset states, and public binding sources.
3. A failed pre-commit publication leaves the current public version intact.
4. For moderation, compare the immutable submission hash and snapshot. Do not
   approve the later working draft.
5. Retry with the original idempotency key only when its stored request is
   identical. Otherwise issue a new user-confirmed command.

## Asset processing

1. Confirm the asset belongs to the exact site and remains in the private
   bucket.
2. Compare declared and observed byte size, MIME signature, extension, and
   SHA-256 checksum.
3. Inspect scan and processing status. Infected, malformed, oversized, or
   undecodable assets remain rejected and never receive a public derivative.
4. Retry scanner/storage failures only after the dependency is healthy.
5. Do not delete an asset referenced by a supported draft or immutable
   version. Replace the reference and republish first.

## Domain waiting for DNS or TLS

1. Inspect the domain row and provider-neutral DNS instructions.
2. Confirm the hostname exactly matches the reserved lowercase value and is
   not a platform-owned host.
3. Inspect the bounded `sites.domain.reconcile` job. Provider calls occur
   outside database transactions.
4. A pending or failed hostname must not resolve publicly. Only `active` plus
   verified ownership and active TLS may route.
5. A dead-letter verification job leaves the domain in `needs_attention`.
   Correct DNS and use the explicit Check action to enqueue a fresh bounded
   reconciliation cycle.

## Domain disconnect or provider drift

1. The disconnect command first changes the domain to `removing`, clears
   primary/activation state, and invalidates public routing.
2. The provider cleanup job may then be retried safely. Application routing
   stays disabled while cleanup is ambiguous.
3. Successful cleanup records `removed` and retains the global hostname row as
   takeover protection.
4. Reassignment requires the full reservation and verification workflow; do
   not mutate the existing row manually.

## Preview incident

1. Revoke the exact preview grant.
2. Confirm it was scoped to the authenticated user, site, revision, hash, and
   expiry.
3. Preview assets are resolved only through that exact grant and are
   `private, no-store`.
4. Public route/domain caches never contain preview identities.

## Recovery closure evidence

Record the request/job IDs, safe before/after states, immutable version hash,
authoritative domain or storage read-back, whether a retry occurred, and proof
that no draft/private asset/cross-tenant resource became public.
