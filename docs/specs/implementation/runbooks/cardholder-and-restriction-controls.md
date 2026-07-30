# Cardholder and Currency-Restriction Controls

## Scope and ownership

This runbook covers Mensa M05 cardholder profile patch, card enable/disable,
and D13-gated currency-restriction desired state.

Profile and card-status commands are limited to Platform Admins or Platform
Support with a current, approved `user_support` elevation for the selected
Distributor. Direct Agency and Distributor roles cannot execute them.
Cardholder self-service remains disabled under D12. Currency restriction
publication remains unavailable under D13.

Stop profile commands with `mcards.commands.cardholder_profile` and card status
with `mcards.commands.card_status`.

## Safe diagnostics and privacy

Use command ID, request/provider-request ID, local Distributor, connection,
mapping set, cardholder UUID, card UUID, changed field names, and one-way field
fingerprints. Raw names, email, address, phone, provider credentials, and
authorization headers do not belong in logs, command metadata, audit payloads,
or tickets.

1. Confirm a platform authorization path and `platform.cardholders.manage`.
2. Confirm the support elevation is active when the actor is Platform Support.
3. Confirm the Distributor has no transfer-write ambiguity.
4. Read the cardholder by UUID. Every nested card must belong to a locally
   mapped Distributor card.
5. For profile changes, compare field fingerprints and the authoritative
   read-back. Any address change must contain the full contracted address
   block; phone changes are unsupported.
6. For card status, confirm the exact nested card, current state, explicit
   confirmation, and operational reason.

## Retry and ambiguity

Each command records one immutable idempotency binding and dispatches no more
than once. Never retry a provider mutation automatically. A command whose
desired card state already exists is a durable zero-dispatch success.

A definite authorization, validation, mapping, or not-found failure is failed.
A timeout or uncertain transport result is ambiguous until an authoritative
cardholder read proves the intended profile/card state. Divergence is not
permission to issue a second command.

Platform Integrations may use the shared manual-reconciliation API only with
an external evidence reference and reason. Close matched commands without a
second provider write. Compensate through a new confirmed command only after
the prior outcome is definite.

## Currency restrictions

Restriction drafts validate a mapped currency and the contracted rule shapes,
then record immutable desired state with `precedenceState: unresolved`. D13 is
a hard boundary: the runtime registers no Currency restriction write and no
route can dispatch one. Local platform approval remains non-executable.

Close incidents with authorization/elevation evidence, mapping and transfer
state, one-dispatch count, PII-safe before/after fingerprints, authoritative
read-back or manual evidence, final reconciliation state, and confirmation
that no D12 self-service or D13 restriction dispatcher was reached.
