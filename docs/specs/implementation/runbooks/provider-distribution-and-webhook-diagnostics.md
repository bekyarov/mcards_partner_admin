# Provider Distribution and Webhook Diagnostics

## Scope and ownership

This runbook covers Lyra L05 read-only Admin, Marketer, and Webhooks
diagnostics, including Agency ↔ Marketer mappings. Platform Operations owns
connections and mapping review. Agency administrators may inspect only the
Marketer chain explicitly mapped to their local Agency and the mCards
Distributor/card resources already mapped to Distributors they currently
govern.

Provider credentials, provider Marketer membership, and Admin visibility never
grant local identity, governance, permission, or tenant access.

## Expected states

- An Agency requires one active, independently confirmed Marketer mapping on
  the same active connection as its governed Distributor mappings.
- A mapping version is either `active` or `retired`; retired versions remain
  review evidence.
- Admin and Marketer lists are bounded provider pages.
- Webhook list/show and supported events are desired-state diagnostics only.
  `signedDeliveryVerified=false` remains visible until the signed delivery
  contract gate is independently passed.
- Auth usernames, Basic secrets, HMAC secrets, tokens, and credentials are
  removed by the response contract before a diagnostic can leave the server.

## Safe diagnosis

1. Capture the local request ID and safe provider request IDs from the failed
   console.
2. Confirm the user has the relevant local permission:
   `partner.integrations.read` or `platform.integrations.read`.
3. Confirm the connection is active and healthy without viewing its credential
   value.
4. Review the Agency mapping version, connection, provider Marketer UUID,
   reviewer note, and confirmation evidence.
5. Compare the governed local Distributor IDs and active mapping-set resources
   with the Marketer Distributor/card references.
6. Inspect the platform topology page for missing feature, syndication,
   assignment, or webhook references.
7. Treat missing, inconsistent, malformed, throttled, and unavailable results
   as degraded diagnostics. Never convert them to an empty topology.

## Recovery

- If the Agency ↔ Marketer association is wrong, retire the active mapping with
  a reason and create a newly reviewed version. Never edit history in place.
- If Distributor/card ancestry is inconsistent, correct and revalidate the
  Distributor mapping through the Amber mapping workflow before retrying.
- If the provider is unavailable or throttled, follow
  [Provider degraded mode](provider-degraded-mode.md). Reads are safely
  retryable; no provider state was mutated.
- If Webhooks returns secret-shaped fields, stop rollout and retain the raw
  response only in an approved secure provider escalation channel. Do not add
  those fields to local evidence or logs.

## Closure evidence

Record the local mapping version, connection ID, local request ID, safe provider
request IDs, operation keys, mapping reviewer, observed mismatch, corrective
action, and successful read-back. Never record credential or webhook secret
material.
