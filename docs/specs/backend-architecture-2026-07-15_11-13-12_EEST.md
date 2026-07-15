## Recommended direction

Build this as a tenant-aware modular monolith around PostgreSQL, Better Auth, and the existing Next.js application.

The central hierarchy should be:

```text
mCards Platform
└── Partner
    ├── Partner users and applications
    └── Distributor programs
        ├── Distributor team
        ├── Brand, site, app, card, and entitlements
        ├── Cardholders
        ├── Campaigns, perks, and messages
        └── Transactions and analytics
```

This closely matches the product already represented by the UI. Microservices would add operational cost without solving the current problems, which are tenancy, persistence, authorization, and upstream synchronization.

## What exists today

The codebase contains a fairly complete product prototype:

- Partner administration across distributors, applications, moderation, analytics, transactions, users, settings, and landing pages.
- Distributor administration for members, card design, app configuration, features, campaigns, perks, messaging, activity, analytics, and team access.
- Public B2B application and distributor onboarding.
- Distributor-owner invitations.
- Cardholder signup and app experiences.
- Better Auth with email/password and mCards SSO.
- mCards Management and Currency API clients.
- Drizzle/PostgreSQL, currently storing only authentication records.

The network-builder domain is currently represented as TypeScript fixtures in [types.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/lib/network-builder/types.ts:1) and [service.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/lib/network-builder/service.ts:15). User-facing writes—including applications, cardholders, card configuration, and entitlements—mostly go into browser storage through [use-local-list.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/components/prototype/use-local-list.ts:5) and [use-prototype-distributor-state.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/components/distributor/use-prototype-distributor-state.ts:46).

Both TypeScript and ESLint currently pass.

## Target back-end structure

```text
Next.js pages / API routes
          │
          ▼
Authentication + RequestContext
(user, partner, distributor, memberships)
          │
          ▼
Policy engine
(permission + scope + resource state)
          │
          ▼
Application services
(commands, queries, transactions)
          │
          ├── Identity & access
          ├── Partner management
          ├── Distributor onboarding
          ├── Program configuration
          ├── Cardholders
          ├── Engagement
          ├── Moderation/publishing
          ├── Ledger/analytics
          └── Integrations
          │
          ▼
Repositories / mCards adapters / outbox
          │
          ├── PostgreSQL
          ├── Object storage
          ├── mCards APIs
          └── Background jobs
```

Suggested internal structure:

```text
lib/modules/
  identity/
  partners/
  distributors/
  onboarding/
  program-config/
  cardholders/
  engagement/
  moderation/
  ledger/
  integrations/
  audit/

lib/authz/
  context.ts
  permissions.ts
  policies.ts

lib/db/
  schema/
  repositories/

app/api/v1/
  partners/
  distributors/
  public/
  cardholder/
  webhooks/
```

React components should call route handlers or server-side application services. They should not contain persistence or authorization decisions.

## System-of-record boundaries

Use PostgreSQL for:

- Partners and distributors.
- Memberships, roles, invitations, and access policy.
- Applications and onboarding state.
- Draft and published brand, card, site, and app configuration.
- Feature entitlements and distributor feature selections.
- Campaign drafts, perks, messages, moderation, and publishing history.
- External-ID mappings, synchronization state, audit records, and exports.

Treat mCards as authoritative for:

- Issued cards and their operational status.
- Balances and balance mutations.
- Settled transaction/activity facts.
- Other resources already maintained by the mCards Management API.

For ambiguous objects such as campaigns, establish one explicit rule: preferably create drafts locally and make mCards authoritative after publication. Never allow the same mutable record to be independently edited in both systems.

## Core database model

The first production schema should include:

- `users`, `accounts`, `sessions`
- `platform_memberships`
- `partners`
- `partner_memberships`
- `distributors`
- `distributor_memberships`
- `applications`
- `invitations`
- `feature_catalog`
- `partner_entitlements`
- `distributor_features`
- `card_products`, `card_product_versions`
- `sites`, `site_versions`
- `app_configs`, `app_config_versions`
- `cardholders`
- `enrollments`
- `card_instances`
- `campaigns`, `perks`
- `messages`, `message_deliveries`
- `transactions`
- `moderation_submissions`
- `external_connections`, `external_mappings`
- `webhook_events`, `sync_runs`
- `outbox_jobs`
- `audit_events`

Important modeling choices:

- Rename the current `Network` concept to `Partner`; reserve “network” for product language.
- A `user.role` column must not determine tenant access. One user may administer Partner A, operate Distributor B, and be a cardholder in Distributor C.
- Store roles on memberships, with `partner_id` or `distributor_id`.
- Put `partner_id` on all tenant-owned records and `distributor_id` on distributor-owned records.
- Use database constraints to ensure a distributor-scoped record belongs to the same partner.
- Separate a person/cardholder from their `enrollment` in a distributor program.
- Version publishable configuration rather than overwriting it. Keep one draft and one published version pointer.
- Store invitation tokens hashed, expiring, single-use, and revocable.
- Treat transactions as append-only.

## Recommended roles

Roles should be permission templates attached to a scope, not global user types.

### Platform roles

- `platform_admin`: manages every partner, integration, entitlement, and support operation.
- `platform_support`: tenant-wide read and diagnostics; no ordinary content publishing, user-role changes, or balance mutations. Any temporary elevation should be time-limited and audited.

### Partner roles

- `partner_owner`: full partner control, billing/security settings, admins, distributors, and entitlements.
- `partner_admin`: full operational control except ownership transfer and the most sensitive integration/security settings.
- `partner_operator`: applications, distributor onboarding, invitations, moderation, and operational member support.
- `partner_analyst`: analytics, transactions, exports, and audit history; read-only elsewhere.

### Distributor roles

- `distributor_owner`: full distributor control, including team membership and activation.
- `distributor_admin`: program configuration and operations, excluding ownership transfer.
- `distributor_operator`: cardholder support, transactions, imports, and routine operational work.
- `distributor_marketer`: sites, campaigns, perks, messages, and analytics; no member administration or financial mutation.
- `distributor_analyst`: read-only analytics, transactions, campaigns, and audit history.

### End-user identity

- `cardholder`: self-service access only—own profile, cards, balances, rewards, and activity.

`prospect` should be an application state, not an authorization role. Anonymous users can submit an application, and an authenticated applicant can optionally receive permission to view only their own application.

## Permission families

Use granular permissions such as:

```text
partner.read
partner.update
partner.members.manage
partner.integrations.manage

application.create
application.read
application.review
application.approve

distributor.create
distributor.read
distributor.update
distributor.suspend
distributor.members.manage

entitlement.manage
feature.enable

site.edit
site.submit
site.publish
card.edit
card.submit
card.publish
app_config.edit
app_config.publish

cardholder.read
cardholder.invite
cardholder.update
cardholder.suspend
cardholder.export

campaign.read
campaign.write
campaign.publish
perk.manage
message.compose
message.send

transaction.read
transaction.export
balance.adjust

moderation.review
analytics.read
audit.read
```

Key boundaries:

- Only platform/partner roles grant entitlements; distributors may enable only entitled features.
- Publishing can require partner moderation while draft editing remains distributor-controlled.
- `message.send`, `cardholder.export`, `balance.adjust`, role changes, suspension, and publishing should always produce audit events.
- Partner admins may access their distributors, but never another partner.
- Distributor roles are limited to assigned distributors.
- Cardholders may access only records connected to their own enrollment.

## Enforcement model

Every protected operation should follow this pattern:

```ts
const context = await requireRequestContext();

await authorize(context, {
  permission: "campaign.publish",
  partnerId,
  distributorId,
  resource,
});

return campaignService.publish(context, command);
```

Enforcement must happen:

1. In API/server actions before the service call.
2. Again in repository queries through mandatory tenant filters.
3. Optionally through PostgreSQL RLS as defense in depth.

Do not rely on hidden buttons or navigation. The current prototype permission map in [permissions.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/lib/network-builder/permissions.ts:3) is useful as a starting vocabulary, but it is only consulted by a small part of the UI.

## Workflows to formalize

Use explicit state transitions:

- Application: `submitted → under_review → approved | rejected`
- Distributor: `draft → pending_review → provisioning → invited → active → suspended`
- Invitation: `pending → accepted | revoked | expired`
- Publishable content: `draft → submitted → approved → published → archived`
- Enrollment: `invited → pending_verification → active → suspended`

Approving an application should perform one database transaction that:

1. Marks the application approved.
2. Creates the distributor draft.
3. Creates the owner invitation.
4. Writes an audit event.
5. Adds email/provisioning work to the outbox.

External calls should occur after commit through retryable jobs with idempotency keys.

## Immediate security priorities

Before connecting the prototype UI to real customer data:

1. Protect all mCards proxy routes with server-validated sessions, permissions, and tenant scope. The proxy currently treats API paths as a CORS concern and continues without authentication in [proxy.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/proxy.ts:60).

2. Remove or lock down `/api/mcards/auth`. It currently returns the upstream service access token to the caller in [route.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/app/api/mcards/auth/route.ts:4).

3. Never expose the shared mCards service identity. All upstream operations must run server-side and be filtered through local external mappings.

4. Validate the real Better Auth session and scoped membership on every protected page/API. Cookie presence alone is not authorization.

5. Remove full JWT-claim logging from [mcards-sso.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/lib/auth/mcards-sso.ts:88). Enforce accepted issuer and audience instead of merely warning about an unknown issuer.

6. Replace global role checks with membership-based policies. The current database role list has no partner/distributor scope in [auth.ts](/Users/miroslavbekyarov/Dev/mcards_partner_admin/lib/db/schema/auth.ts:7).

7. Add Zod validation, rate limits, duplicate protection, CSRF/origin protection where appropriate, request IDs, and structured audit logging.

## Implementation order

1. **Security foundation:** close upstream token exposure, protect APIs, introduce request context and deny-by-default authorization.
2. **Tenancy and IAM:** partners, distributors, memberships, invitations, scoped role templates.
3. **Replace fixtures:** persist applications, distributor setup, brand/card/app/site drafts, features, and audit records.
4. **Publishing and moderation:** versioned drafts, approval policies, published projections.
5. **mCards integration:** external mappings, read synchronization, webhooks/reconciliation, outbox-based publishing.
6. **Operations:** cardholders, enrollments, campaigns, perks, messages, exports.
7. **Analytics:** append-only transaction mirror, aggregate tables/materialized views, scheduled refreshes.

The best first production slice is: partner/distributor memberships → application approval → distributor creation → secure owner invitation → authenticated distributor dashboard. That slice establishes the tenancy and authorization foundation everything else depends on.
