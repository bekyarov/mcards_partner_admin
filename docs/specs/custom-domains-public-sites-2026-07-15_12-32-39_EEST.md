# Custom domains for partner and distributor public sites

## Status

- Draft implementation specification
- Created: 2026-07-15
- Scope: public sites produced by the Partner and Distributor site builders
- Assumed hosting provider: Vercel

## Summary

Partners and distributors should be able to publish their site-builder websites on a branded hostname such as:

```text
cards.partner.com
rewards.distributor.com
```

The feature will use one Next.js deployment. DNS directs the branded hostname to the deployment, and the application resolves the incoming hostname to the correct partner or distributor and renders that tenant's published site version.

Custom domains apply only to public, published websites. Partner Admin, Distributor Admin, site-builder previews, authentication, API administration, and cardholder application routes remain on the canonical platform domain.

Most of the onboarding lifecycle will be automated through the hosting provider:

1. A user enters a hostname in the site builder.
2. The application registers that hostname with Vercel.
3. The application retrieves and displays the DNS records required by Vercel.
4. The customer makes the one required change at their DNS provider.
5. The application polls verification and certificate status.
6. Once ready, the domain is activated and begins serving the published site.

The application must never invent or hardcode provider DNS values. Vercel remains authoritative for the exact A, CNAME, or TXT records required for a hostname.

## Goals

- Serve Partner public sites on verified Partner-owned custom domains.
- Serve Distributor public sites on verified Distributor-owned custom domains.
- Keep a single application deployment and a single site-rendering implementation.
- Automate provider registration, DNS instructions, verification, TLS provisioning status, activation, and removal.
- Keep draft site content private and serve only an explicitly published site version.
- Provide default platform-managed subdomains that can be activated without per-tenant DNS configuration.
- Preserve a platform URL for previews, diagnostics, and fallback behavior.
- Make tenant resolution deterministic, secure, observable, and cacheable.

## Non-goals

- Custom domains for Partner Admin or Distributor Admin.
- Custom-domain authentication or cross-domain session sharing.
- Custom domains for the cardholder application.
- Hosting separate Next.js deployments for individual tenants.
- Automatically accessing a customer's registrar or DNS provider without explicit authorization.
- Supporting arbitrary wildcard domains owned by customers in the first release.
- Building integrations with every DNS provider in the first release.
- Allowing a domain to display draft or preview content.

## Existing application context

The current public routes are path-based:

```text
/networks/sign-up                    Partner public site
/networks/sign-up/onboarding         Partner onboarding flow
/networks/[distributor]              Distributor public site
/networks/[distributor]/sign-up      Distributor signup flow
```

The site builder already distinguishes `partner` and `distributor` site types. The production implementation should persist Partner, Distributor, Site, Site Version, and Domain records rather than resolve public websites from TypeScript fixtures or browser local storage.

The current prototype service also creates a local prototype distributor for unknown slugs. This behavior must not participate in production domain resolution. An unknown hostname or unknown production slug must result in a not-found response.

## Terminology

- **Canonical platform domain:** The domain hosting the administration application, for example `app.mcards.com`.
- **Platform site URL:** A public site URL under a domain controlled by the platform.
- **Default tenant domain:** A platform- or Partner-managed subdomain issued automatically to a tenant.
- **Custom domain:** A hostname owned by a Partner or Distributor, such as `cards.customer.com`.
- **Apex domain:** A registrable root hostname such as `customer.com`.
- **Subdomain:** A hostname below an apex, such as `cards.customer.com`.
- **Published site version:** The immutable content snapshot currently visible to the public.
- **Domain provider:** The infrastructure provider responsible for accepting the hostname and provisioning TLS, initially Vercel.

## Product behavior

### Domain choices

Each public site can have:

1. A platform URL that always exists.
2. An optional default tenant subdomain.
3. Zero or more verified custom domains.
4. At most one primary public domain.

Example:

```text
Platform URL:          app.mcards.com/sites/distributor/nova-market
Default tenant domain: nova.cards.partner.com
Custom domain:         rewards.novamarket.com
Primary domain:        rewards.novamarket.com
```

The first release may support one custom domain per site in the UI while retaining a data model capable of multiple aliases.

### Recommended customer-facing model

Offer two clear options:

```text
Instant branded address
nova.cards.partner.com
No DNS changes required

Your own domain
rewards.novamarket.com
Requires one DNS change
```

Default tenant domains should use a wildcard domain already controlled by the platform or Partner. Fully custom customer domains require the owner to add the DNS records provided during onboarding.

### Public URL behavior

Once a custom domain becomes primary:

- Public navigation generated by the site builder uses paths relative to the current origin.
- Search metadata uses the primary domain as the canonical origin.
- The ordinary platform site URL redirects to the primary custom domain.
- An explicit builder preview URL continues to render on the canonical platform domain and never redirects.
- Non-primary active aliases redirect to the primary domain while preserving the path and query string.

## How DNS resolution works

For a typical subdomain such as `cards.customer.com`, the domain owner adds a CNAME record supplied by the application:

```text
Type:  CNAME
Name:  cards
Value: <target returned by Vercel>
```

The runtime sequence is:

```text
Browser requests https://cards.customer.com/about
                    │
                    ▼
Customer DNS follows the CNAME to Vercel
                    │
                    ▼
Vercel terminates TLS and forwards the request to this project
                    │
                    ▼
The request still contains Host: cards.customer.com
                    │
                    ▼
The application resolves the host to a Partner or Distributor site
                    │
                    ▼
The published site version renders the /about page
```

Vercel may additionally require a TXT ownership record, especially when a hostname is associated with another account or project. The setup UI must render the provider response rather than assume that a single CNAME is always sufficient.

For an apex domain, Vercel may require an A, ALIAS, or provider-specific configuration. Apex domains can already host the customer's primary website, so the UI must warn that changing the apex record may replace existing web traffic. Subdomains are the recommended initial path.

DNS records for web traffic do not inherently replace email MX records, but the product should avoid implying that apex changes are risk-free.

## Automation model

### What can be fully automated

- Reserving the hostname in the application database.
- Registering the hostname with the Vercel project.
- Retrieving required DNS and ownership-verification records.
- Displaying provider-specific instructions.
- Polling domain verification and TLS certificate readiness.
- Retrying temporary provider failures.
- Activating the application hostname mapping.
- Selecting a primary domain and configuring application redirects.
- Removing the hostname from the active routing map and from Vercel.
- Auditing the entire lifecycle.

### What cannot be automated by default

The application cannot modify DNS records owned by the customer unless one of these conditions is true:

- The customer explicitly connects a supported DNS provider through OAuth or an API token.
- The customer delegates a DNS zone or subdomain to infrastructure controlled by the platform.
- The platform registered and manages the domain on the customer's behalf.

The recommended first release automates everything except the customer's one-time DNS change.

### Future DNS-provider integrations

A later release can offer a `Connect DNS provider` action. After explicit authorization, a provider adapter could create the required record automatically. This requires provider-specific OAuth or API support, tightly scoped credentials, secure token storage, revocation handling, audit logs, and a manual fallback.

This work should remain separate from the initial Vercel domain-provider integration.

### Delegated Partner subdomains

Partners that want automatic Distributor addresses can delegate or point a wildcard domain once:

```text
*.cards.partner.com → the platform deployment
```

The application can then issue addresses without per-Distributor DNS changes:

```text
nova.cards.partner.com
lumen.cards.partner.com
river-city.cards.partner.com
```

A wildcard DNS record only directs traffic to the platform. It does not authorize arbitrary subdomains. The application must still serve content only for hostnames explicitly assigned to an active Distributor.

## Data model

### `sites`

```text
id                       uuid primary key
partner_id               uuid not null
distributor_id           uuid null
site_type                partner | distributor
slug                     varchar not null
draft_version_id         uuid null
published_version_id     uuid null
created_at               timestamp not null
updated_at               timestamp not null
```

Constraints:

- A Partner site has no `distributor_id`.
- A Distributor site has a `distributor_id` belonging to `partner_id`.
- A tenant has at most one site of each supported public site type.

### `site_versions`

```text
id                       uuid primary key
site_id                  uuid not null
version_number           integer not null
content                  jsonb not null
created_by_user_id       uuid not null
created_at               timestamp not null
published_at             timestamp null
```

Site versions are immutable after publication. Publishing updates `sites.published_version_id` in the same transaction that records the publish event.

### `custom_domains`

```text
id                       uuid primary key
hostname                 varchar not null unique
site_id                  uuid not null
partner_id               uuid not null
distributor_id           uuid null
domain_kind              platform | default_subdomain | custom
status                   pending | awaiting_dns | verifying | active | failed | disabled
is_primary               boolean not null default false
redirect_to_primary      boolean not null default true
provider                 varchar not null default 'vercel'
provider_domain_id       varchar null
provider_status          varchar null
certificate_status       varchar null
verification_data        jsonb null
error_code               varchar null
error_message            text null
last_checked_at          timestamp null
activated_at             timestamp null
disabled_at              timestamp null
created_by_user_id       uuid not null
created_at               timestamp not null
updated_at               timestamp not null
```

Required constraints:

- `hostname` is globally unique after normalization.
- Only one primary active domain is allowed per site.
- `partner_id` and `distributor_id` must match the referenced site.
- A Partner site domain must not have a Distributor owner.
- A Distributor domain must reference a Distributor belonging to the same Partner.
- Disabled domains remain reserved for a cooldown period before another tenant can claim them.

### `domain_events`

Domain lifecycle events should be auditable either in a dedicated table or the general audit log:

```text
id
custom_domain_id
actor_user_id
event_type
old_status
new_status
metadata
created_at
```

Example events include `domain.requested`, `provider.registered`, `dns.instructions_updated`, `verification.started`, `domain.activated`, `domain.failed`, `domain.primary_changed`, and `domain.removed`.

## Hostname normalization and validation

Before storing a hostname:

1. Trim surrounding whitespace.
2. Remove a trailing dot.
3. Convert to lowercase.
4. Remove a port only in local-development parsing, never from submitted production input.
5. Convert internationalized domains to their ASCII IDNA form.
6. Reject URL schemes, paths, queries, fragments, credentials, and wildcard input.
7. Reject IP addresses, `localhost`, invalid public suffixes, and single-label production names.
8. Reject canonical platform hosts and other reserved infrastructure hosts.
9. Reject a hostname already reserved by another site.

The UI may accept a pasted URL for convenience, but the server must extract and validate only the hostname before persistence.

## Authorization

- A Partner owner or appropriately privileged Partner administrator can manage the Partner site's domains.
- A Distributor owner or appropriately privileged Distributor administrator can request and manage that Distributor site's domains.
- A Partner may require approval before a Distributor custom domain is registered or activated.
- Platform support may inspect domain status but should not change tenant domain ownership without an audited elevation path.
- Every mutation must verify the membership and resource scope on the server.

## Domain lifecycle

### State transitions

```text
pending
   │ provider registration succeeds
   ▼
awaiting_dns
   │ required DNS becomes visible
   ▼
verifying
   │ hostname and certificate are ready
   ▼
active

Any non-terminal state ── unrecoverable error ──► failed
Any state              ── removal/disablement ──► disabled
failed                 ── user retry            ──► awaiting_dns or verifying
```

Application status should be derived from both provider hostname state and certificate state. Traffic should be considered ready only when routing ownership is verified, TLS is ready, and the application mapping is active.

### Create flow

1. User submits a hostname from the relevant site builder.
2. Server normalizes and validates it.
3. Server checks authorization and global uniqueness.
4. Server creates a `pending` record and audit event.
5. An idempotent background job registers the hostname with Vercel.
6. The job stores the provider identifier, required records, and raw provider status.
7. The domain moves to `awaiting_dns`.
8. The UI displays the exact DNS instructions.
9. A verification job polls with exponential backoff and a user may request a manual recheck.
10. When DNS is detected, the domain moves to `verifying` while TLS is provisioned.
11. When all readiness checks pass, the domain becomes `active` and the routing cache is updated.
12. If this is the site's first active domain, it may become primary automatically according to product policy.

The create operation must be idempotent. Retrying after a timeout must not create duplicate provider registrations or duplicate database rows.

### Primary-domain flow

Changing the primary domain must:

1. Confirm that the target domain belongs to the site and is active.
2. Update the old and new primary flags transactionally.
3. Invalidate site URL and metadata caches.
4. Record an audit event.
5. Cause non-primary public URLs to redirect to the new primary while preserving path and query.

### Removal flow

1. Confirm authorization and require explicit user confirmation.
2. Disable the application routing mapping immediately.
3. If the domain was primary, select a valid fallback or return the site to its platform URL.
4. Remove the provider domain asynchronously and idempotently.
5. Retain an audit record and a hostname tombstone/cooldown.
6. Invalidate the routing cache.

Application routing must stop before or at the same time provider removal begins, so a detached hostname never serves another tenant's content.

## Provider abstraction

Infrastructure-specific behavior should sit behind an interface such as:

```ts
type DomainProvider = {
  registerDomain(hostname: string): Promise<ProviderDomain>;
  getDomainStatus(hostname: string): Promise<ProviderDomainStatus>;
  requestVerification(hostname: string): Promise<ProviderDomainStatus>;
  removeDomain(hostname: string): Promise<void>;
};
```

The application service translates provider-specific states into the product states defined above. Provider responses should be retained for diagnostics but must not be sent to clients without filtering secrets and irrelevant account information.

The Vercel adapter should support:

- Adding the hostname to the configured project and team.
- Reading required configuration and ownership-verification records.
- Requesting verification when appropriate.
- Reading hostname and certificate readiness.
- Removing the hostname from the project.

Provider access tokens and project/team identifiers are server-only secrets. No provider token may be exposed through a public API or client bundle.

## Application APIs

Suggested authenticated management endpoints:

```text
GET    /api/v1/sites/{siteId}/domains
POST   /api/v1/sites/{siteId}/domains
GET    /api/v1/sites/{siteId}/domains/{domainId}
POST   /api/v1/sites/{siteId}/domains/{domainId}/verify
POST   /api/v1/sites/{siteId}/domains/{domainId}/make-primary
DELETE /api/v1/sites/{siteId}/domains/{domainId}
```

Suggested internal job operations:

```text
register-domain
refresh-domain-status
remove-domain
invalidate-domain-routing
```

API responses should expose a normalized instruction format rather than raw Vercel responses:

```json
{
  "domain": {
    "hostname": "cards.customer.com",
    "status": "awaiting_dns",
    "isPrimary": false
  },
  "instructions": [
    {
      "type": "CNAME",
      "name": "cards",
      "value": "provider-returned-target",
      "purpose": "traffic"
    }
  ]
}
```

Mutation endpoints must be idempotent where possible and rate limited to avoid provider abuse or accidental polling storms.

## Request routing

### Routing map

The canonical database is the source of truth. Runtime routing should use a low-latency cache containing only active mappings:

```text
hostname → site type, site ID, Partner ID, Distributor ID, primary hostname
```

Cache entries are written only after activation and removed immediately on disablement. Database changes and provider calls must not be performed on every page request.

### Proxy algorithm

For each public page request:

1. Read the trusted incoming hostname supplied by the deployment platform.
2. Normalize it for lookup.
3. Ignore canonical platform hosts and continue normal path routing.
4. Resolve an exact active hostname from the routing cache.
5. Return a generic not-found response if the host is unknown or inactive.
6. Redirect to the primary host if this is an alias configured to redirect.
7. Rewrite the request to an internal site route while preserving the public path and query.

Example:

```text
Host: rewards.novamarket.com
Path: /offers?source=email

Internal rewrite:
/_sites/distributor/3b95.../offers?source=email
```

The public browser URL must remain unchanged after a rewrite.

### Internal routes

Suggested structure:

```text
app/
  _sites/
    partner/[siteId]/[[...path]]/page.tsx
    distributor/[siteId]/[[...path]]/page.tsx
```

If Next.js route naming or exposure makes `_sites` unsuitable, use another reserved internal prefix. Direct access to internal routes on the canonical host should return not found unless an explicit internal preview capability is present.

Partner and Distributor renderers may share a generic published-site renderer, but tenant lookup and supported page definitions should remain explicit.

### Unknown hosts

Unknown custom hosts must never fall through to the canonical application homepage, login screen, a prototype tenant, or another tenant's site. They should receive a generic 404 response without tenant information.

## Publishing and caching

Domain routing and site publication are separate concerns:

- A verified active domain may display a `Site not published` response until a published version exists.
- Publishing does not alter DNS or provider configuration.
- Domain changes do not publish draft content.

The public renderer should load only `published_version_id`. Published versions should be cached by site/version identity and invalidated when the published pointer changes.

Recommended cache keys or tags:

```text
domain:{hostname}
site:{siteId}
site-version:{versionId}
```

Publishing should invalidate `site:{siteId}` and relevant public metadata. Domain activation, primary changes, and removal should invalidate `domain:{hostname}`.

Because the proxy rewrites a hostname to a stable internal site identifier, the site renderer can cache output independently for each published site instead of rendering directly from request headers.

## Builder user experience

Both Partner and Distributor site builders should contain a `Domains` or `Publish and domains` panel.

### Empty state

```text
Your site is currently available at:
nova.cards.partner.com

[Connect your own domain]
```

### Add-domain form

- Hostname input with an example such as `cards.yourcompany.com`.
- Recommendation to use a subdomain.
- Warning when an apex domain is entered.
- Explanation that no registrar password is required.
- Clear indication that the domain affects only the published public site.

### DNS instruction state

Display each record in copyable fields:

```text
Type    CNAME
Name    cards
Value   <exact provider target>
```

If a TXT verification record is required, show it as a separate required step. Include provider-neutral instructions explaining that the records are added wherever the customer manages DNS.

Actions:

- Copy individual value.
- Copy all records.
- `I've added these records` / `Check again`.
- Remove domain.

### Status presentation

Use product statuses rather than raw provider strings:

```text
Not configured
Waiting for DNS
Checking DNS
Creating secure certificate
Active
Needs attention
Disabled
```

The UI should show the last check time and actionable error guidance. DNS propagation can take time, so a pending state must not be presented as an immediate failure.

### Active state

Show:

- Primary-domain badge.
- `Open published site` action.
- `Copy URL` action.
- Certificate/HTTPS status.
- `Make primary` for eligible aliases.
- `Disconnect domain` with confirmation.

## URL generation and site navigation

Public-site components should use relative links for pages within the same published site:

```text
/
/about
/offers
/join
```

They should not embed internal paths such as `/networks/[slug]`. Absolute public URLs should be generated through a server-side site URL service that selects:

1. Active primary domain.
2. Active default tenant domain.
3. Canonical platform site URL.

Builder previews use a separate preview URL service and must never accidentally resolve to the primary public domain.

## Search and social metadata

For each published site:

- Set the canonical URL to the active primary domain.
- Generate page metadata using the published site configuration.
- Generate Open Graph and social URLs from the primary origin.
- Generate `robots.txt` and sitemap URLs for the primary domain.
- Redirect active aliases to avoid duplicate indexing.
- Do not index builder previews or unpublished sites.
- Preserve canonical paths when switching the primary domain.

## Security considerations

### Tenant isolation

- Resolve an exact active hostname; do not infer a slug from hostname text.
- Confirm the domain record and site share the same Partner and Distributor scope.
- Treat all incoming `Host` and forwarded-host values as untrusted until validated against deployment and application rules.
- Trust proxy headers only when the hosting platform is known to overwrite and sanitize them.
- Never accept a site ID from the browser as proof of hostname ownership.

### Domain ownership and takeover protection

- Require provider verification before activation.
- Prevent two tenants from reserving the same normalized hostname.
- Keep disabled-domain tombstones for an appropriate cooldown period.
- Recheck domains that lose valid DNS routing and disable them after a defined grace policy.
- Remove application mapping before releasing a provider registration.
- Never automatically attach a previously used hostname to a different tenant without fresh ownership verification.

### Provider integration

- Keep provider credentials server-side.
- Use the least privileged provider token available.
- Redact provider errors before returning them to clients.
- Rate limit create, verify, and remove operations.
- Audit all state-changing operations.
- Protect jobs against duplicate delivery and replay.

### Published content

- Serve only immutable published snapshots.
- Sanitize or constrain builder content according to the site builder's content model.
- Ensure a custom hostname cannot expose Partner Admin, Distributor Admin, API administration, preview, or internal site routes.

## Reliability and reconciliation

Provider operations and database transactions cannot be atomic together. Use idempotent jobs and reconciliation:

- Store the desired application state before making a provider call.
- Record provider identifiers and the latest observed state.
- Retry transient failures with exponential backoff.
- Reconcile pending and active domains on a schedule.
- Detect active database domains missing from the provider.
- Detect provider domains no longer represented in the database.
- Alert on prolonged verification, certificate failures, and provider-removal failures.

Manual `Check again` actions should enqueue or invoke the same idempotent status-refresh operation used by scheduled reconciliation.

## Observability

Track at least:

- Domain registrations requested, completed, and failed.
- Time from registration to DNS detection.
- Time from DNS detection to certificate readiness.
- Verification retries and provider error codes.
- Unknown-host request counts.
- Requests per active custom domain.
- Domain routing cache hit and miss rates.
- Active domains with stale or invalid DNS.
- Domain removals awaiting provider cleanup.

Structured logs should include the domain record ID and site ID, but provider access tokens and sensitive verification material must be redacted.

## Testing strategy

### Unit tests

- Hostname normalization and rejection rules.
- Apex versus subdomain detection.
- Provider-state to product-state mapping.
- Primary domain selection.
- Public URL generation.
- Alias redirect construction with path/query preservation.
- Authorization for Partner and Distributor scopes.

### Integration tests

- Create-domain idempotency.
- Duplicate hostname rejection across tenants.
- Vercel adapter success, pending, conflict, and failure responses.
- DNS instructions containing CNAME only, TXT only, and multiple records.
- Verification polling and state transitions.
- Certificate pending and certificate failure handling.
- Primary-domain transaction behavior.
- Removal ordering and cleanup retries.
- Cache updates on activation, primary change, and removal.

### Routing tests

- Partner hostname renders only the assigned Partner's published site.
- Distributor hostname renders only the assigned Distributor's published site.
- Unknown hostname returns a generic 404.
- Pending and disabled domains do not render content.
- Direct access to reserved internal site routes is blocked.
- Aliases redirect to the primary host with path and query intact.
- Draft content never appears on a custom domain.
- Platform administration routes cannot be reached through a custom domain.

### End-to-end tests

- Add a domain, display records, simulate verification, and activate it.
- Publish a new site version and observe updated public content.
- Change the primary domain and verify redirects and metadata.
- Disconnect a domain and verify that routing stops immediately.
- Confirm that Partner and Distributor builders expose identical lifecycle behavior with correct tenant authorization.

Local development can use hostnames such as `partner.localhost` and `nova.localhost`, or a configurable local host map, without calling Vercel.

## Rollout plan

### Phase 1: Published-site foundation

- Persist Partner and Distributor sites.
- Persist immutable site versions and published pointers.
- Create dedicated public-site renderers.
- Remove prototype fallback behavior from production tenant resolution.

### Phase 2: Platform and default domains

- Add the domain data model.
- Add exact hostname resolution and internal rewrites.
- Configure a platform wildcard domain.
- Automatically assign default Partner and Distributor subdomains.
- Add primary-domain URL generation and cache invalidation.

### Phase 3: Guided custom domains

- Implement the Vercel provider adapter.
- Add builder domain settings.
- Register custom domains automatically.
- Display exact DNS instructions.
- Poll verification and certificate status.
- Support activation, retry, primary selection, and removal.

### Phase 4: Production hardening

- Add scheduled reconciliation and alerts.
- Add domain health monitoring and invalid-DNS policy.
- Add alias redirects, canonical metadata, sitemap, and robots behavior.
- Exercise domain takeover and tenant-isolation tests.
- Document support procedures.

### Phase 5: Optional DNS automation

- Evaluate demand for DNS-provider integrations.
- Add explicitly authorized provider connections one provider at a time.
- Consider delegated Partner DNS zones for high-volume Distributor provisioning.

## Acceptance criteria

- A permitted Partner user can connect a hostname to the Partner's published public site.
- A permitted Distributor user can connect a hostname to the Distributor's published public site.
- The application obtains DNS instructions from Vercel and does not hardcode them.
- A customer can complete setup by making the displayed DNS change and clicking `Check again`, without support intervention.
- The application automatically detects verification and TLS readiness and marks the domain active.
- Requests to an active hostname render the correct published site while preserving the custom URL.
- Draft content, admin routes, authenticated application routes, and internal routes are unavailable through the custom domain.
- Unknown, pending, failed, and disabled hostnames never render tenant content.
- Only verified active domains can become primary.
- Non-primary aliases redirect to the primary hostname without losing the path or query string.
- Domain removal stops application routing immediately and cleans up the provider registration asynchronously.
- Domain lifecycle operations are authorized, idempotent, auditable, and covered by automated tests.

## Decisions recommended by this specification

- Use one Vercel project and one Next.js deployment.
- Limit custom domains to published public sites.
- Recommend customer subdomains over apex domains.
- Use Vercel as the initial domain and certificate provider.
- Retrieve exact DNS instructions from the provider instead of generating fixed values.
- Keep PostgreSQL as the canonical source and a low-latency active-domain cache for request routing.
- Rewrite custom-host requests to stable internal site routes.
- Serve immutable published site versions only.
- Offer automatic wildcard-based default domains alongside customer-owned custom domains.
- Start with one manual customer DNS change and automate the rest.

## Open product and infrastructure decisions

- What canonical platform domain and wildcard domain will be used in production?
- Can Distributors activate custom domains directly, or must a Partner approve them?
- Will the first UI support one custom domain or multiple aliases per site?
- Should the platform URL redirect immediately after a custom domain becomes primary?
- How long should disabled hostname tombstones be retained?
- What grace period should apply when an active domain stops pointing to the platform?
- Which background-job and low-latency routing-cache implementations will be used?
- Are apex domains included in the first release or deferred until subdomain onboarding is proven?
- Is a future DNS-provider connection flow valuable enough to justify credential and provider-integration complexity?
