# Database migrations

Drizzle is the only production migration authority. Generate migrations from the
schema barrel, then review and extend the SQL for PostgreSQL features that Drizzle
does not model directly.

`0000_organization-foundation.sql` is the canonical empty-to-current baseline. It
includes the pre-existing Better Auth tables and the first `app` schema slice. Do
not run it blindly against a database previously provisioned with `db:push`; first
verify that the existing tables match the baseline and establish migration history
through a separately reviewed release procedure.

Production and staging migrations must use `MIGRATION_DATABASE_URL`. Runtime
traffic must use a separate non-owner role without `BYPASSRLS`.

Custom SQL in the organization foundation enforces:

- immutable organization classification;
- Partner-only and Distributor-only profile rows;
- Partner-to-Distributor governance direction;
- valid half-open governance intervals; and
- no overlapping active governance periods for a Distributor.

The identity/access and invitation migrations additionally enforce membership
period uniqueness, role/scope compatibility, terminal invitation state, complete
selected-Distributor snapshots, append-only audit, and immutable idempotency and
outbox envelopes. The governance-transfer migration adds a durable two-party
approval workflow, one-open-transfer uniqueness, immutable approvals/status
history, transfer state-machine enforcement, Partner-scoped RLS, and atomic
half-open governance rollover. Membership lifecycle hardening makes ended and
expired periods immutable and prevents owner expiry, suspension, or role removal
from leaving an organization without a current non-expiring recovery Owner.
Support elevation records use separate request/approval identities, immutable
permission snapshots, a four-hour maximum, automatic authorization expiry, and
append-only grant semantics. Scheduled Distributor transfers execute through the
outbox worker, retain durable failure state, and expose a separately permissioned,
audited platform override path without weakening Partner-scoped tenant policies.
The platform-owned role catalog is synchronized through
`db/seeds/authorization-catalog.ts` using migration credentials.

The temporal constraint requires the reviewed `btree_gist` extension. Do not use
`drizzle-kit push` outside disposable local databases.
