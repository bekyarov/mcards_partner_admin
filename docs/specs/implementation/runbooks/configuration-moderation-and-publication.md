# Configuration, Moderation, and Publication

## Scope and ownership

This runbook covers Mensa M01 typed Distributor configuration, draft
revisions, immutable submitted versions, inherited moderation policy,
entitlement resolution, local publication, and rollback-by-republication.
Distributor owners own draft intent. The effective Agency moderation owner
decides review-required submissions. Platform Operations owns projection and
migration recovery.

Provider publication is not part of M01. Every M01 publication records
`provider_publication_status=not_requested`; later provider adapters must add
their own command, read-back, reconciliation, flag, and recovery evidence.

## Invariants

- A Distributor has at most one root and one mutable draft for each closed
  configuration kind.
- Draft writes require an expected revision. A stale writer cannot overwrite a
  newer document.
- Submitted version content, hash, provenance, schema version, and source draft
  revision are database-immutable.
- A newer submission supersedes an older pending submission without rewriting
  either version.
- Distributor-specific moderation policy overrides Agency policy; kind-specific
  policy overrides the `all` policy. No effective policy defaults to
  `review_required`.
- Only an approved immutable version can publish.
- Publication recomputes the required entitlement. A deny, pending review,
  expired grant, or absent grant fails closed.
- Publications are append-only. Rollback republishes a prior approved version
  and creates new history.
- Public, signup, cardholder, and admin projections read only the current
  published version and use the registry's deterministic root ordering.

## Diagnose a blocked draft or submission

1. Record Distributor ID, configuration kind, root ID, draft revision,
   submission/version ID, request ID, and content hash.
2. For a revision conflict, reload the workspace. If the current content hash
   equals the attempted content, treat it as a successful replay; otherwise
   reconcile the editors explicitly.
3. For validation failure, use the returned field path and message. Do not
   patch stored JSON or bypass the closed schema.
4. For a pending review, resolve the effective policy in this order:
   Distributor/kind, Distributor/all, governing Agency/kind, Agency/all.
5. Compare the submitted immutable document with the currently published
   document. Record a bounded decision reason without copying secrets or
   unnecessary PII.

## Diagnose blocked publication

1. Confirm the version belongs to the requested Distributor and root and is
   `approved` or a prior `superseded` version selected for rollback.
2. Resolve the registry entitlement key and inspect effective status, source
   revision, contributing grants, constraints, evaluation time, and next
   recompute time.
3. Inspect active grant effect, priority, validity, provenance, and transfer
   behavior. Highest priority wins and deny wins a tie.
4. Do not let a Distributor self-grant an entitlement. Agency inheritance or
   platform authority must issue the grant through the audited service.
5. After publication, read the current projection and verify publication ID,
   number, version ID, content hash, and audience ordering.

## Recovery

- Retry the same draft content, submission, moderation decision, or current
  publication safely; application services return the existing durable result.
- Never update an immutable version or publication directly.
- To correct content, save a new draft revision and submit a new version.
- To reverse a bad publication, publish the prior approved/superseded version
  with a reason. Do not delete history.
- If projection state and publication history disagree, stop publication,
  retain both IDs, and have Platform Operations rebuild the replaceable
  projection from the selected append-only publication only after validating
  root/version ancestry.
- A governance transfer with unresolved published-configuration
  reconciliation continues to block provider writes independently of local
  M01 publication.

## Closure evidence

Retain Distributor/root/draft/version/submission/publication IDs, request IDs,
schema versions, content hashes, moderation policy and decision, effective
entitlement source revision, publication projection read-back, and rollback
result where applicable. Do not copy full configuration documents into tickets
when hashes and bounded field-level differences are sufficient.
