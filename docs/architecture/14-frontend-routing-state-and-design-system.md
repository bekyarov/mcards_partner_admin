# Frontend Routing, State, and Design System

## Status

- Status: Working architecture outline
- Primary sources: [Partner Admin PRD](../partner-admin-prd-onboarding-education-training-help-systems.md), [Site Builder Specification](../specs/site-builder-architecture-and-publishing-2026-07-15_16-29-09_EEST.md), [Implementation Plan](../specs/fully-functional-implementation-plan-2026-07-16.md)

## Purpose

Define Next.js routing, server/client boundaries, data access, mutation handling, UI state, module-owned presentation, design-system usage, accessibility, and vertical-aware experiences.

## Established decisions

- Preserve stable public and portal URLs; route groups may reorganize files without changing URLs.
- Route files compose module APIs and UI; they do not own persistence or authorization policy.
- Server components load authenticated/scoped data when possible.
- Client state is limited to transient interaction and optimistic feedback; durable business state lives on the server.
- Public sites render immutable published snapshots and do not ship builder code.
- Domain-specific components live with their owning module; `components/ui` contains reusable visual primitives only.
- UI permission states improve usability but never replace server authorization.
- The interface is responsive, keyboard-accessible, role-aware, and vertical-aware.

## Experience shells

- Authentication and invitation claim.
- Partner Admin portal.
- Distributor Admin portal.
- Partner and Distributor public sites.
- Cardholder signup and app.
- Platform support and diagnostics.

## Deep-dive work remaining

- Produce the route tree, layouts, error boundaries, loading states, and auth redirects.
- Define server component, route handler, and client query responsibilities.
- Define form, optimistic mutation, cache invalidation, stale-data, and conflict patterns.
- Define organization switcher, route context, and callback safety.
- Define design tokens, component ownership, accessibility gates, and visual regression coverage.
- Define removal plan for localStorage, prototype state, and fixture fallbacks.

