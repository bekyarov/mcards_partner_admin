# Identity, Authentication, and Authorization

## Status

- Status: Working architecture outline
- Primary sources: [Backend Architecture](../specs/backend-architecture-2026-07-15_11-13-12_EEST.md), [Distributor Transfers and Multi-Organization Membership](../specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md), [Batch Invitations](../specs/batch-organization-user-invitations-2026-07-15.md)

## Purpose

Define local user identity and Better Auth, organization membership, roles, scopes, invitations, request context, server-side permission evaluation, and the strict separation from mCards API authentication.

## Established decisions

- A user has one identity and can hold memberships in any number of organizations.
- Better Auth is the only product authentication and session system. Partner Admin does not share an end-user authentication layer, session, or JWT with mCards.
- Agencies, Distributors, users, memberships, roles, access scopes, invitations, and organization selection are local records. mCards UUIDs are external resource mappings, never authorization principals.
- Sessions identify the user; they do not carry one permanently authoritative domain role.
- Role templates attach to memberships and are valid only for the selected organization type.
- The initial role catalog is platform-managed. Custom organization-owned roles remain disabled until privilege ceilings, assignment, and lifecycle semantics are complete.
- A membership may hold multiple compatible roles.
- Agency membership scope is separate from role and may be Agency-only, all governed Distributors, or selected Distributors.
- Distributor access may be direct or inherited; the authorization result records the path used.
- Every protected request reloads and validates membership, governance, permissions, and applicable entitlements server-side.
- Invitation tokens are hashed, expiring, revocable, single-use, and never sufficient without controlled identity binding.
- mCards calls occur only after local authorization, through a server-side adapter or worker using a separate integration credential. Browsers never receive or submit that credential.

## Request context

```text
identity
+ selected organization
+ active direct membership
+ active governance and inherited membership, when applicable
+ role-template permissions
+ access scope
+ entitlements and resource policy
= effective authorization
```

## mCards integration boundary

- Protect every local route that causes an mCards read or command with a real Better Auth session, organization scope, permission, and mapped external resource.
- Never return the mCards `Authorization` credential to a client or accept an mCards bearer token as a Partner Admin login.
- Do not map users, organizations, cardholders, or cards by mutable names, email, or phone. Resolve explicit connection-scoped external mappings.
- Treat upstream mCards access control as an additional provider boundary, not as a substitute for local authorization.
- Treat cookie presence and hidden UI controls as insufficient authorization.
- Add CSRF/origin protection, rate limits, request IDs, validation, and audit.

## Deep-dive work remaining

- Finalize role-template seeds, compatibility constraints, assignability rules, and permission vocabulary.
- Define login, organization selection, last-selection, and invitation-claim sequence diagrams.
- Define cache policy and revocation latency for request context.
- Define platform support elevation and break-glass access.
- Define ownership transfer, membership expiry, recovery, MFA, and high-risk confirmation policy.
- Define migration from the current `users.role` without trusting it in production authorization.
- The prototype mCards SSO callback/plugin and related JWT configuration are retired. Better Auth is the only login and session authority.
