# Marketer Assignment Chain

## Scope and ownership

This runbook covers Mensa M04 local desired state for the Admin feature →
Marketer syndication → Distributor assignment → selected-card chain. Agency
operators may request immutable desired intent. Platform Integrations owns
final review and provider execution. Each create, update, removal, and
syndication-settings operation has an independent server flag.

Local approval does not bypass mapping, transfer, entitlement, operation-flag,
one-attempt, or authoritative read-back gates.

## Safe diagnostics

Use the intent ID/content hash, request ID, connection, reviewed
Agency/Marketer mapping, active Distributor mapping set, feature, syndication,
assignment, provider Distributor, and selected-card UUIDs. Do not use display
names as authority.

1. Confirm the Agency actor has current governance scope and
   `partner.integrations.manage`; provider dispatch requires a Platform actor
   with `platform.integrations.manage`.
2. Confirm the reviewed Agency/Marketer mapping and active Distributor mapping
   belong to the same connection.
3. Read the Admin feature and Marketer syndication. Confirm the syndication
   business UUID is the mapped Marketer.
4. For update/remove, read the assignment and confirm its Distributor UUID.
5. Confirm every selected card is present both in the active local mapping set
   and authoritative provider diagnostics.
6. For removal, confirm the current Agency projection is denied and is in
   `assignment_required` only after every mapped card cleanup matched.
7. Inspect transfer-write safety. Any ambiguity keeps provider execution
   blocked.

## Idempotency, recovery, and partial chains

Identical content for the same feature and Distributor returns the existing
immutable intent. A different desired document has a different content hash
and review record.

Approved intents execute through the versioned one-attempt dispatcher. Create,
update, remove, and syndication-settings mutations are never blindly retried.
After a timeout, the dispatcher reads the complete assignment or syndication
collection; it records `ambiguous` unless exact desired state is proven.
Reusing the idempotency key returns the original command. A stale removal is
rejected if Agency policy was re-allowed, the assignment identity changed, or
card cleanup is no longer the proven preceding stage.

## Stop and closure evidence

Remove the affected `mcards.commands.marketer_assignment_*` or
`mcards.commands.marketer_syndication_settings` flag if an intent targets an
unexpected tenant or chain. Reads, local intent, review, and history remain
available.

Close an investigation with the intent ID/hash, actor authorization, reviewed
mapping IDs, transfer-safety result, authoritative feature/syndication/
assignment/card evidence, local review decision, command ID, zero-or-one
dispatch evidence, complete read-back, and final Agency provider projection.
