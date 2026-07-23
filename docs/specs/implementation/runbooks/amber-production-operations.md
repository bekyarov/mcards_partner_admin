# Amber Production Operations

## Production authority

Amber administration is available only through an active local session and a
server-resolved platform, Agency, Distributor, or support-elevated permission
path. `AUTH_BYPASS_ENABLED` is not honored by any Amber administration layout.
Fixture services, prototype role switchers, and browser storage are not
authoritative fallbacks.

Identity, governance, permissions, invitations, access reviews, transfers,
provider mappings, launch state, jobs, and audit evidence are database-backed.
mCards never decides which organization or user may enter a workspace.

## Shell states

- **No session:** redirect to sign-in.
- **No workspace:** redirect to the appropriate portal error; never select an
  unrelated fallback workspace.
- **Missing permission:** show an accessible access-not-granted state and hide
  the command.
- **Later-phase capability:** show a locked, phase-labelled notice. Do not load
  or serialize fixture data behind the notice.
- **Degraded provider state:** show safe category and operator guidance; block
  launch or provider writes where required.
- **Support elevation:** display the time-limited support banner. Every request
  re-evaluates expiry, revocation, organization, and permission bounds.

## Operator dashboards

The platform Operations page summarizes connection health, mapping state,
launch state, jobs, access reviews, invitations, and transfers. Its recent
audit projection deliberately omits before/after metadata and job payloads.

Use the dedicated pages for action:

- mCards: connection, mapping, validation, manual provider work, and launch;
- Jobs: attempts, dead letters, manual retry, and expired-lease recovery;
- Transfers: approval, execution, reconciliation, and evidence;
- Access: support-elevation request, approval, expiry, and revocation;
- Organizations: identity and lifecycle controls.

Agency and Distributor Audit pages are tenant-authorized projections of the
append-only local audit stream.

## Prototype containment

Direct URLs for later Lyra, Mensa, or Norma modules return a capability-accurate
locked state through the production workspace shell. They may not import
fixture services, localStorage hooks, role switchers, or prototype components.
Re-enabling one requires its named phase to replace the route with a durable
vertical slice and update the release evidence.

The legacy `/api/mcards/*` routes remained generic no-store `404` responses
through Amber. Lyra L07 removed them after their modern replacements and
migration proof passed; see
[Lyra production operations](lyra-production-operations.md).

## Backfill and rollout

Migration `0022_amber_backfill.sql` is idempotent and fail-closed:

- creates missing Agency and Distributor profile shells;
- gives legacy memberships the least-privileged `organization_only` scope;
- creates missing Distributor launch rows as `mapping_required` with unknown
  readiness;
- refuses closure if the removed global identity role or an unscoped
  membership remains.

It does not infer roles, governance, mappings, or provider IDs from emails,
names, slugs, credentials, or mCards data. Missing reviewed facts require an
operator workflow after migration.

## Release and incident checks

Before Amber rollout:

1. apply clean-install and populated-baseline migration suites;
2. regenerate the permission matrix;
3. run tenant, credential-exposure, proxy-containment, invitation, support,
   transfer, mapping, launch, jobs, audit, and protected-surface suites;
4. run type-check, lint, documentation validation, and production build;
5. confirm later-phase routes show locked notices and no Amber route imports
   prototype authority;
6. verify a direct Distributor user, inherited Agency user, platform
   administrator, support user, and unrelated user in isolated sessions;
7. preserve release correlation IDs, migration ledger, build output, and test
   counts.

If an Amber page shows fixture data, a role switcher, or browser-local state,
treat it as a security incident: remove the route from navigation, deploy the
locked notice, inspect audit activity, and rerun the protected-surface matrix.
