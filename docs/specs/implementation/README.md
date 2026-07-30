# Partner Admin Implementation Control

## Status

- Program source: [Architecture-Aligned mCards Implementation Phases](../architecture-aligned-mcards-implementation-phases-2026-07-23.md)
- Product scope: [Architecture-Aligned Maximum mCards Capability Scope](../architecture-aligned-mcards-capability-scope-2026-07-23.md)
- Baseline commit: `0f780c9`
- Implementation branch: `feature/partner-admin-implementation`
- Current phase: focused Norma N02–N03 / NS00–NS09 implementation is active.
  NS00–NS01 are complete; durable builder, preview, publication, moderation,
  route, renderer, and domain paths are implemented with remaining
  content/asset, operational, and closure gates recorded in `progress.md`.

This directory is the persistent control plane for the implementation program. It is intentionally smaller and more operational than the architecture and product documents.

## Records

| Record | Purpose |
|---|---|
| [Baseline inventory](baseline.md) | Exact implementation state at `0f780c9` |
| [Progress](progress.md) | Phase state, evidence, blockers, and next work |
| [Decisions](decisions.md) | Resolved, defaulted, gated, and blocked decisions |
| [Traceability](traceability.md) | Source requirement → phase mapping |
| [mCards operation registry](mcards-operation-registry.md) | Generated operation classification and enablement boundary |
| [Feature flags](feature-flags.md) | Rollout, stop, ownership, and removal rules |
| [Authorization matrix](permission-matrix.md) | Generated roles, permissions, assignment ceilings, support elevation, and cardholder boundary |
| [Runbooks](runbooks/README.md) | Recovery procedures and required templates |
| [Pinned contracts](../../contracts/mcards/2026-07-23/README.md) | Immutable Swagger evidence, manifest, and machine-readable operations |

## Update protocol

After every phase:

1. update phase status and evidence in `progress.md`;
2. add or resolve decision records without rewriting history;
3. link source requirements to code, migrations, tests, flags, and runbooks;
4. regenerate the operation registry if contract classification changes;
5. run `npm run docs:implementation:validate`;
6. run the repository test, type-check, lint, and build gates.

Contract-gated work may be prepared behind a disabled flag, but it cannot be described as complete or enabled without the named external evidence.
