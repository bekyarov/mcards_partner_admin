# Admin Feature, Asset, Distribution, and Syndication Operations

## Scope and ownership

This runbook covers Mensa M03 platform operations for existing mCards Admin
features: scalar feature patches, distribution settings,
display/secondary/campaign/banner asset publication, banner removal, and
syndication create/update/status/removal.
Platform Integrations owns provider mappings, approved desired state, command
rollout, and recovery. Security owns the private asset bucket and scanner.

Feature and syndication creation remain Tier C and default off behind their own
flags. Distribution and assignment-mode writes accept only the confirmed local
allowlist captured by an immutable approved version.

Disable the affected `mcards.commands.admin_feature_update`,
`mcards.commands.admin_distribution`, `mcards.commands.admin_syndications`, or
create flag immediately for an unexplained provider mutation, cross-feature
result, unexpected duplicate, secret exposure, or persistent read-back
divergence.

## Runtime prerequisites

- Only the exact operation flag is enabled for the approved platform-operator
  cohort.
- The actor has `platform.integrations.manage`.
- The connection is active, healthy, environment-safe, and has `admin.read`,
  `admin.features.write`, and the reads required for bounded Marketer impact.
- An active, platform-approved local-feature/provider-feature link exists.
- A mutable draft has been explicitly approved into an immutable version after
  impact review. Every command pins that version and content hash.
- Assets are privately staged, decoded, size/type validated, scanned clean, and
  referenced by the approved version.
- The private bucket and scanner configuration described in the M02 asset
  runbook are healthy.

Missing authority, capability, credentials, mapping, scan evidence, approval,
or flag state fails closed before dispatch.

## Signals and safe identifiers

Use request ID, provider request ID, command ID, connection ID, local feature
key, provider feature UUID, approved version ID/hash, asset ID, banner UUID, and
syndication UUID. The platform console exposes the latest 100 safe command
summaries and a bounded downstream impact projection.

Never put credentials, authorization headers, private asset bytes, scanner
tokens, raw PII, or unreviewed provider payloads in logs or tickets.

## Diagnostic sequence

1. Disable the command flag if the provider outcome or scope is unexplained.
2. Confirm the actor's active platform membership and integration permission.
3. Confirm the active connection, environment, capability, and exact
   local/provider feature link.
4. Load the immutable approved version; compare its content hash, patch, asset
   identities, banner-removal IDs, and syndication intent with the command.
5. Review the bounded preflight. If coverage is truncated, do not claim the
   downstream impact is complete.
6. For an asset, verify object integrity, decoded metadata, clean scan evidence,
   approved-version reference, and provider resource/URL evidence.
7. Read the feature, banners, and syndications through the registered Admin
   read adapters. Inspect Marketer assignments and cards through the registered
   bounded impact reads.
8. Compare authoritative provider state with the exact approved desired state.
   An HTTP success or timeout alone is never proof of the resulting state.

## Retry and idempotency classification

- Each provider command dispatches at most once. The adapter never
  automatically retries a mutation.
- Reusing an idempotency key returns its original command only when the input
  hash matches. A different input fails closed.
- An already-applied patch, missing removal target, or already-matching
  syndication becomes a durable zero-dispatch reconciled command.
- Do not create a new command after timeout or transport ambiguity until
  authoritative state or manual evidence resolves the existing command.
- A rejected asset is never retried. A failed clean asset may use a new command
  only after the prior outcome is definite and current provider state is known.

## Ambiguous and divergent outcomes

A timeout may have occurred before or after provider mutation. The command
therefore remains `ambiguous` unless authoritative read-back proves the exact
desired state. Divergent read-back is evidence of mismatch, not permission to
dispatch again.

An authorized Platform Integrations operator may record manual reconciliation
only after inspecting authoritative provider state and retaining an external
evidence reference plus reason. A matched asset requires its verified HTTPS
provider URL; a matched banner publication also requires its provider resource
UUID. A matched feature patch advances the local publication pointer to the
pinned approved version. Manual reconciliation is audited and makes no provider
request.

For a divergent result, keep the command and any affected asset in failed or
divergent state. Create a new approved version for compensation; never edit an
approved version or prior command.

## Stop, compensation, and gated operations

Remove the affected Admin operation flag from `PARTNER_ADMIN_ENABLED_FLAGS`
and redeploy. Reads, drafts, approval history, impact inspection, and command
history remain available.

Compensation is always a new draft, explicit approval, and guarded command.
Do not delete provider-command, approved-version, asset, publication,
projection, or audit history.

Do not bypass these contract-gated capabilities:

- Admin feature create: Tier C and D06/lifecycle evidence required.
- Distribution update: only approved, provider-confirmed modes are accepted.
- Syndication create: Tier C duplicate/lifecycle/reconciliation evidence
  required.
- Syndication assignment-mode update: only approved, provider-confirmed modes
  are accepted.

## Communication and closure evidence

Support communication may include safe local/provider identifiers, affected
capability, reconciliation state, bounded impact summary, and next review time.
Do not include secrets, private objects, or raw unreviewed payloads.

Close the incident only with:

- flag/cohort and actor-permission evidence;
- connection, feature-link, and approved-version/hash evidence;
- bounded impact and any truncation disclosure;
- command ID with zero-or-one dispatch evidence;
- authoritative read-back or audited manual evidence reference;
- final command, projection/publication, and asset state;
- confirmation that no disabled operation-specific path was reached;
- confirmation that no unrelated feature, Marketer, assignment, Distributor,
  or card was affected.
