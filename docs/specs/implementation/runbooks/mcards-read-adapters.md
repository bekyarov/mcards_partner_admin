# mCards Read Adapter Operations

## Ownership and scope

- Owner: platform integrations operations.
- Applies to the registered Distributors v1, Cards v1, Currency v2, Payment v2,
  Webhooks v2, Admin v1, and Marketer v1 read adapters.
- Card Distribution is not registered and must remain unavailable.

## Diagnose

1. Identify the local connection, operation key, correlation ID, attempt count,
   provider request ID, and last-success time from safe request evidence.
2. Confirm the operation is registered for the connection environment and that
   the connection declares its required capability.
3. Confirm connection health, exact allowlisted hostname, active mapping, and
   mapping-to-connection identity. Never substitute a browser-supplied host or
   provider parent UUID.
4. Distinguish authentication, authorization, not-found, rate-limit, timeout,
   provider-error, and malformed-contract outcomes. Do not translate any of
   them into an empty collection.

## Recovery

- Authentication/configuration: rotate or repair the credential reference and
  run the connection health check. Do not log or return the credential.
- Rate limit: respect the bounded retry classification and provider
  `Retry-After`; stop traffic if continued reads would amplify throttling.
- Timeout/5xx: retry only through the bounded read policy. Use the correlation
  and provider request IDs when escalating.
- Malformed response: compare the redacted response shape with the pinned
  contract, keep the affected capability degraded, and update its narrow
  boundary schema only after review.
- Parent or connection mismatch: treat as an authorization/integrity incident;
  do not repair by copying external IDs between mapping sets.

## Closure evidence

Record the operation key, connection/environment, safe error category, attempt
count, correlation IDs, contract version, recovery action, authoritative
read-back, and first successful time. Never attach response bodies containing
PII, credentials, or unrestricted provider data.
