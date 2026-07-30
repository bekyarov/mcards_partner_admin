# Marketer Assignment Chain

## Scope and ownership

This runbook covers Mensa M04 local desired state for the Admin feature →
Marketer syndication → Distributor assignment → selected-card chain. Agency
operators may request or moderate intent. Platform Integrations owns final
review. Provider execution is unavailable while D04, D05, and D11 remain
unresolved.

The `mcards.commands.marketer_assignments` flag does not create a dispatcher.
Local approval does not bypass a gate.

## Safe diagnostics

Use the intent ID/content hash, request ID, connection, reviewed
Agency/Marketer mapping, active Distributor mapping set, feature, syndication,
assignment, provider Distributor, and selected-card UUIDs. Do not use display
names as authority.

1. Confirm the Agency actor has current governance scope and
   `partner.integrations.manage`.
2. Confirm the reviewed Agency/Marketer mapping and active Distributor mapping
   belong to the same connection.
3. Read the Admin feature and Marketer syndication. Confirm the syndication
   business UUID is the mapped Marketer.
4. For update/remove, read the assignment and confirm its Distributor UUID.
5. Confirm every selected card is present both in the active local mapping set
   and authoritative provider diagnostics.
6. Inspect transfer-write safety. Any ambiguity keeps provider execution
   blocked.

## Idempotency, recovery, and partial chains

Identical content for the same feature and Distributor returns the existing
immutable intent. A different desired document has a different content hash
and review record.

There is no partial provider chain to retry in the current release: every
provider call made by M04 is a GET. If diagnostics fail partway, retain the
local request context, restore healthy reads/mappings, and run preflight again.
Never infer that an assignment exists from a timeout or incomplete list.

If the external policies are later approved, implement a separate
versioned dispatcher that records each completed provider effect, reads it
back, and resumes from the first unproven effect. Do not retrofit mutation into
the current gated-intent service.

## Stop and closure evidence

Remove `mcards.commands.marketer_assignments` from the enabled flags if local
intent is being created for an unexpected tenant or chain. Reads and history
remain available.

Close an investigation with the intent ID/hash, actor authorization, reviewed
mapping IDs, transfer-safety result, authoritative feature/syndication/
assignment/card evidence, local review decision, and proof that no Marketer
write was dispatched.
