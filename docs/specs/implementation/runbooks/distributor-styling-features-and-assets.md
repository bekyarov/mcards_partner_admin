# Distributor Styling, Feature Bundles, and Assets

## Scope and ownership

This runbook covers Mensa M02 commands for mapped Distributor-card styling,
private presentation assets, and feature bundles. The product owner owns desired
configuration; Platform Integrations owns connection/feature mappings and
provider recovery; Security owns the private bucket and malware scanner.

Escalate a cross-tenant result, secret exposure, unexpected duplicate, or
unexplained provider mutation immediately. Disable the affected server flag
before further investigation.

## Runtime prerequisites

- `mcards.commands.distributor_styling` or
  `mcards.commands.distributor_features` is enabled only for the approved
  cohort.
- The active connection has `distributors.read` and the exact styling or
  feature-write capability.
- A validated active mapping contains the target Distributor card.
- Feature commands require an active platform-approved
  connection/local-feature link.
- Asset staging requires `NEXT_PUBLIC_SUPABASE_URL`,
  `SUPABASE_SERVICE_ROLE_KEY`, and `PARTNER_ADMIN_PRIVATE_ASSET_BUCKET`. The
  bucket must exist and be private.
- Scanning requires an HTTPS `PARTNER_ADMIN_ASSET_SCANNER_URL` and
  `PARTNER_ADMIN_ASSET_SCANNER_TOKEN`. The scanner must return the strict
  `{ clean, evidenceReference }` response.

Missing configuration fails closed. It never changes a feature flag,
entitlement, moderation decision, mapping, or permission.

## Signals and identifiers

Use the application request ID, provider request ID, command ID, local
Distributor ID, mapping-set ID, connection ID, configuration-version ID, and
asset ID. Never copy a credential, raw authorization header, private object
bytes, or scanner token into a ticket.

The Distributor command-history API returns the latest 100 safe command
summaries. Command intent, dispatch count, response hash, read-back,
reconciliation status, and audit events remain durable.

## Diagnostic sequence

1. Disable the affected command flag if outcomes are unexplained.
2. Confirm local membership/permission and current Distributor governance.
3. Confirm the approved published configuration and effective entitlement.
4. Confirm the active connection, mapping set, complete mapped-card set, mapping
   revision, and capability.
5. For a feature, confirm its active local/provider link and inspect the
   authoritative provider catalog and card-feature list.
6. For an asset, confirm purpose, hash, dimensions, scan status/evidence,
   private object availability, and that the published configuration references
   the exact asset ID.
7. For product-level feature publication, inspect the durable parent
   reconciliation and every card child plan. A parent is complete only when
   every child has authoritative matched read-back.
8. Read provider styling or card features through the registered read adapter.
9. Compare the read with the immutable command intent; do not infer success
   from an HTTP timeout or a local UI message.

## Retry classification

- A command is dispatched at most once. Transport errors are never
  automatically retried.
- Reusing the same idempotency key only returns its original command.
- A new feature command may be submitted only after authoritative preflight.
  Already-applied add/order/state requests become reconciled no-ops.
- A failed clean asset remains private and may be retried with a new
  idempotency key after the previous outcome is proven definite.
- A rejected asset is never retried. Upload a new object.
- A pending scan may use the scan-recovery endpoint after the scanner is
  healthy; it does not publish the asset.
- An `action_required` or ambiguous card child is not automatically
  redispatched. Resume reuses its durable child evidence and requires an
  operator to resolve the existing command outcome first.

## Ambiguous and divergent outcomes

Do not issue another asset upload while its command is ambiguous. Provider URLs
do not expose a content hash, so a changed URL alone does not prove that the
observed object is the staged file.

An authorized Platform Integrations operator may record manual reconciliation
only after inspecting authoritative provider state and retaining an external
evidence reference and reason. A matched asset additionally requires the
verified HTTPS provider URL. This action is audited; it does not call the
provider. A divergent result keeps the asset locally failed with no published
URL.

For feature or text-styling divergence, refresh the authoritative workspace.
Submit a new command only when the current provider state and approved desired
state make the next effect duplicate-safe.

Agency revocation compensation is removal-only: local entitlement is denied
immediately, every mapped card is cleaned and read back, and only then is a
Marketer assignment-removal intent queued. If the provider assignment chain is
unmapped or ambiguous, the projection remains blocked. Never enable or bundle
a feature from the revocation worker.

## Stop and compensation

Remove the command flag from `PARTNER_ADMIN_ENABLED_FLAGS` and redeploy. Reads,
local drafts, moderation, and command history remain available. Do not delete
command intents, asset rows, feature-link history, provider evidence, or audit
events.

Compensation is a new approved local version followed by a new guarded command;
never edit a published version or old command. Private failed/rejected objects
remain non-public until retention maintenance is approved.

## Communication and closure evidence

Support communication may include the local command/asset ID, safe status,
affected capability, and next review time. Do not include provider credentials,
private images, or scanner secrets.

Close the incident only with:

- flag/cohort state;
- permission, entitlement, moderation, mapping, and connection evidence;
- command ID and one-attempt dispatch evidence;
- authoritative provider read-back or manual evidence reference;
- final reconciliation and asset state;
- audit-event reference;
- confirmation that no unrelated tenant or card was affected.
