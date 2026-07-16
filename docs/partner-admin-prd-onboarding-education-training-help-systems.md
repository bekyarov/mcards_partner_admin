# Product Requirements Document (PRD)

## Document Control

- **Product name:** Partner Admin
- **Platform host:** mCards
- **Product model:** Multi-tenant, multi-vertical branded card-network operating system
- **Primary audiences:** Partner Admins, Distributor Admins, cardholders, and prospective distributors
- **Supported vertical profiles:** Retail, hospitality, membership, nonprofit, celebrity, church, school, and sports team
- **Document version:** 1.0
- **Scope:** Current repository capabilities as of July 16, 2026
- **Date:** July 16, 2026

> This document adapts the structure of the “My Church Ministry Wallet” PRD to the current Partner Admin product. Church-specific assumptions have been replaced by the multi-vertical platform behavior that exists in the repository today. “Current” includes working application foundations and interactive prototype workflows; the implementation boundary in Section 5.4 identifies what is not yet production-backed.

## 1. Executive Summary & Product Vision

**Partner Admin** is a managed operating system for launching and operating branded card networks without requiring each partner or distributor to build its own financial-product infrastructure.

The organizational model has two distinct tenant types:

- **Partners** govern the network and all distributors within their scope. A **Partner Admin is the network administrator**.
- **Distributors** operate individual branded card programs. A **Distributor Admin** manages one distributor workspace.

The product connects four experiences:

1. A public partner site that explains the card-network offer and captures distributor interest.
2. A Partner Admin workspace for distributor intake, provisioning, governance, moderation, reporting, and access management.
3. A Distributor Admin workspace for each distributor to configure its brand, card, site, app modules, benefits, audience growth, team, and operations.
4. A distributor-branded public signup and cardholder app experience.

The same platform can serve retailers, hospitality operators, membership organizations, nonprofits, creators or celebrities, churches, schools, and sports teams. Terminology changes by vertical—for example, customers, supporters, followers, givers, gifts, purchases, and activity—while the shared network model remains consistent.

### Core Objectives

- **Launch:** Turn an organization profile into a provisioned distributor workspace, branded card, public site, and app-ready experience.
- **Governance:** Give a Partner Admin centralized visibility and control across applications, distributors, content changes, users, transactions, and performance.
- **Distributor autonomy:** Let each Distributor Admin operate its program without engineering support while remaining inside partner-defined entitlements and review controls.
- **Audience growth:** Convert existing contacts and public visitors into active cardholders through signup, campaigns, and automated lifecycle journeys.
- **Cardholder value:** Present a branded card, balances, points, QR access, rewards, benefits, updates, and activity in a coherent mobile experience.
- **Multi-vertical reuse:** Apply one product architecture across different organization types while adapting names, journeys, benefits, and reporting language.
- **Operational clarity:** Make launch state, ownership, permissions, review status, and recent activity visible throughout the system.

## 2. Functional Requirements & User Onboarding Flows

### 2.1 Cardholder Onboarding (End-User Journey)

The cardholder journey starts from a distributor-branded public page and demonstrates a short path from interest to an issued digital-card record.

`[ Public Distributor Site ] ➔ [ Enter Details ] ➔ [ Verify Email ] ➔ [ Issue Card ] ➔ [ Open App Experience ]`

- **Entry point:** The user opens a distributor public site at `/networks/[distributor]` and follows its configured call to action, or visits the signup route directly.
- **Step 1: Program discovery:** The public page presents distributor-specific branding, program copy, card terms, configured benefits, proof points, and a signup call to action.
- **Step 2: Contact setup:** The user provides name, email address, and phone number.
- **Step 3: Contact verification:** The current prototype displays a six-digit email verification step. Any six digits complete the simulated verification.
- **Step 4: Digital card issuance:** A cardholder record is created with active status and an issue date, and the card appears in the distributor’s cardholder-management view.
- **Step 5: App handoff:** The user can open the distributor-branded app preview, which uses the card design, theme, and recent activity configured for that distributor.

The current cardholder app preview includes:

- Distributor branding and card artwork.
- Card balance and points summary.
- A QR-code action.
- Recent transaction or program activity.
- Card, activity, and profile navigation.
- A broader configurable app-marketplace preview with Home, Giving, Rewards, Partners, Discounts, Updates, Wallet, QR Pay, and Boosts modules.

The current flow does **not** perform production identity verification, KYC, bank-account opening, physical-card fulfillment, or real wallet-token provisioning.

### 2.2 Distributor Onboarding (Prospect and Organization Journey)

Organizations can enter the system through two complementary paths.

#### Path A: Public Application and Partner Review

`[ Partner Public Site ] ➔ [ Application ] ➔ [ Partner Review ] ➔ [ Provisioning ] ➔ [ Owner Invitation ] ➔ [ Distributor Workspace ]`

- The partner site explains the network offer and routes qualified organizations into an application.
- The application captures company, primary contact, and desired distributor type.
- Submitted applications appear in the Partner Admin distributor pipeline.
- A Partner Admin can inspect the proposed profile, card benefits, capabilities, and launch configuration.
- Pre-launch transactions, cardholders, and operational sections remain visibly locked until approval and provisioning.
- Once provisioned, the distributor receives a workspace, card setup, entitlements, public surfaces, and an owner invitation.

#### Path B: Guided Self-Service Setup

`[ Start Card Network ] ➔ [ Identity ] ➔ [ Card ] ➔ [ Features ] ➔ [ Benefits ] ➔ [ Review and Provision ]`

- **Step 1: Identity:** Set organization name, public slug, owner email, and vertical.
- **Step 2: Card:** Set card name, card label, preview number, and primary, secondary, and accent colors using editable values or presets.
- **Step 3: Features:** Select launch modules and supporter-facing apps. Current modules include Campaigns, Messages, Round-up, and Reports; the app catalog includes Home, Giving, Rewards, Partners, Discounts, Updates, Wallet, QR Pay, and Boosts.
- **Step 4: Benefits:** Configure cashback, loyalty, and points; choose merchant-category or named-merchant eligibility; and optionally create a branded reward currency.
- **Step 5: Review:** Inspect the launch package, provision the distributor shell, and prepare the owner handoff.

The onboarding wizard provides card and app previews throughout setup. A provisioned prototype distributor is stored in the browser and becomes available across the pipeline, distributor admin workspace, public site, signup flow, and app preview.

### 2.3 Partner Admin Onboarding and Network Operations

The Partner Admin is responsible for the full portfolio of distributors governed by a partner network.

`[ Open Partner Portal ] ➔ [ Review Dashboard ] ➔ [ Qualify Applications ] ➔ [ Provision Distributors ] ➔ [ Govern and Report ]`

- **Portal entry:** Open the Partner Admin portal, preserve a safe requested callback URL, and route an authenticated or prototype user to the network workspace.
- **Dashboard orientation:** Review distributor count, active cardholders, monthly volume, pending applications, distributor status, recent applications, and the network landing page.
- **Pipeline management:** Search distributors and applications in table or Kanban form across Application, Review, Draft, Pending Review, Provisioned, Invited, Live, and Suspended stages.
- **Application review:** Inspect an applicant’s profile, proposed card, benefits, capabilities, and configuration before launch.
- **Distributor provisioning:** Create a distributor directly through the guided wizard and hand the workspace to its owner.
- **Network governance:** Review proposed landing-page, distributor-profile, card-design, campaign, and data-import changes; compare current and proposed values; approve or reject with reviewer context.
- **Network reporting:** Review distributor growth, cardholder acquisition, transaction volume, application activity, distributor status mix, and top-volume distributors.
- **Network ledger:** Search and inspect activity across distributors.
- **Public-site management:** Edit the partner public site and application page, manage sections and reusable content, edit the theme, and preview responsive layouts.
- **Organization access:** Invite partner users, assign roles and distributor scopes, edit access, resend or revoke invitations, and distinguish active, pending, expired, and revoked membership.
- **Network settings:** Inspect and manage partner identity, slug, branding, and operational defaults.

### 2.4 Distributor Admin Onboarding and Distributor Operations

The Distributor Admin operates one distributor program after provisioning or invitation acceptance.

`[ Accept Invitation ] ➔ [ Open Distributor Workspace ] ➔ [ Complete Launch Checklist ] ➔ [ Publish Surfaces ] ➔ [ Grow and Operate ]`

- **Invitation claim:** Open a tokenized invitation, review its destination and expiry, and accept access to the distributor workspace.
- **Launch overview:** See live-site, edit-site, and admin shortcuts; a progress-based onboarding checklist; and recent activity.
- **Cardholder management:** Search cardholders, inspect contact and issue status, create or invite a new record, and reset prototype data.
- **Card configuration:** Edit card label, last four digits, visual styling, gradients, and card terms with an immediate preview.
- **Public site configuration:** Edit the distributor homepage and signup page, page sections, reusable content, assets, and theme; show, hide, and reorder sections; preview desktop and mobile layouts; and open a separate preview window.
- **App configuration:** Edit public-page copy, call-to-action text, theme colors, and supporting sections while viewing the customer-facing result.
- **App Marketplace:** Add or remove entitled modules from the supporter experience and preview the resulting mobile app. Home remains the required anchor module.
- **Benefits and offers:** Configure cashback, loyalty, points, eligible merchant categories or merchants, supporter benefits, and campaign-based offers.
- **Custom currency:** Create or disable a branded points currency, name its unit, define everyday and partner earn rates, set a welcome bonus, preview sample earning math, and select boosted offers.
- **Promotion:** Import a contact file, review a conversion funnel, explore automated cardholder journeys, and create one-time email, SMS, or push campaign drafts.
- **Campaigns:** Create, edit, and remove vertical-aware campaigns; configure goals, category, visibility, status, dates, and campaign copy; and review engagement or giving summaries where applicable.
- **Activity and transactions:** Search by anonymous cardholder, merchant, transaction, or reference; filter by transaction type and merchant; and review amount, date, and completion status.
- **Analytics:** Review cardholder or member count, transaction volume, growth, and program-health breakdowns using vertical-specific terminology.
- **History:** Review recent configuration and operational audit events.
- **Team:** Invite direct distributor members, assign distributor roles, edit access, resend or revoke invitations, and view membership status.
- **Settings:** Inspect distributor identity, owner, public slug, and vertical.

### 2.5 Authentication, Roles, and Access Boundaries

The current application model defines Partner Admin, Partner Staff, Distributor Admin, Distributor Staff, Cardholder, and Prospect roles. Permission families cover analytics, distributor creation and updates, feature configuration, network configuration, moderation, transaction read and export, signup management, card configuration, app configuration, cardholder management, and history.

- Partner Admins receive the broadest network-level operational permissions.
- Partner Staff receive read and moderation-oriented access.
- Distributor Admins can configure and operate one distributor program.
- Distributor Staff can support cardholders and inspect distributor operations with reduced configuration access.
- Cardholders and prospects do not receive administrative permissions.
- Partner-level memberships can be scoped to all governed distributors, selected distributors, or none where a role permits it.
- Distributor team memberships are direct to the distributor.
- Protected layouts enforce portal and role boundaries when authentication is enabled.
- Better Auth session, account, verification, password-reset, and invitation foundations are present, with a configurable prototype authentication bypass for development.
- mCards WebView SSO can exchange a bearer token for a Better Auth session through the mCards SSO callback flow.

### 2.6 Latest Roles, Permissions, Multi-Organization, and Transfer Model

The latest organization specification replaces global domain roles with organization-scoped memberships. This is the target authorization architecture; it is more flexible than the current role field and fixture-driven organization switchers.

Source: [Distributor Transfers and Multi-Organization Membership](specs/distributor-transfers-and-multi-org-membership-2026-07-15_11-22-43_EEST.md)

#### Two Organization Types with Stable Identities

The platform has only two organization types:

```text
Organization
├── Partner      — governs a network of distributors
└── Distributor  — operates an individual branded card program
```

Partners and distributors are independent organizations with stable IDs. A distributor is associated with a partner through a time-bound `governs` relationship; it is not a permanently nested record owned by that partner.

```text
Partner A ── governs from Jan 1 to Jun 30 ──> Distributor X
Partner B ── governs from Jul 1 onward ─────> Distributor X
```

When Distributor X transfers, its organization ID, public slug, direct team memberships, cardholders, card configuration, and operating history remain intact. Only the active governance relationship changes.

#### One User Identity, Multiple Organization Memberships

A user has one identity and login but can hold independent memberships in any number of partners and distributors.

```text
User: Maria
├── Partner A       → Partner Admin
├── Partner B       → Partner Analyst
├── Distributor X   → Distributor Owner
├── Distributor Y   → Distributor Marketer
└── Distributor Z   → Distributor Analyst
```

Each membership has its own organization, status, validity window, and one or more compatible role templates. A role is evaluated only inside the selected organization context.

The session should contain the user’s identity, not one globally authoritative role. On every protected request, the server must reload and verify the relevant membership, governance relationship, role templates, and permissions.

Login behavior should become organization selection:

```text
Login
├── One accessible organization  → open it directly
└── Multiple organizations       → show organization switcher
                                    and optionally remember the last selection
```

#### Partner and Distributor Role Families

| Organization | Example role templates | Intended scope |
|---|---|---|
| **Partner** | Partner Owner, Partner Admin, Partner Operator, Partner Analyst | Govern the partner network, its users, and currently governed distributors. Partner Admin is the network-administrator role. |
| **Distributor** | Distributor Owner, Distributor Admin, Distributor Operator, Distributor Marketer, Distributor Analyst | Operate one distributor’s configuration, audience, campaigns, activity, reporting, and team. |

Role templates grant permission families rather than being trusted directly in UI code. Effective authorization should be calculated from:

```text
Authenticated identity
+ selected organization
+ active direct membership
+ active governance relationship, when inherited access is used
+ membership role templates
+ active entitlements and policy constraints
= effective permissions for this request
```

#### Direct Versus Inherited Access

The permission system must preserve how a user obtained access.

**Direct distributor access** comes from a membership in the distributor itself:

```text
Maria → Distributor X → Distributor Operator
```

- It remains valid when the distributor changes partners.
- It does not depend on a partner governance relationship.
- It gives the distributor team operational continuity through a transfer.

**Inherited distributor access** comes from an active Partner membership plus an active governance relationship:

```text
Maria → Partner A → Partner Admin
Partner A currently governs Distributor X
Therefore Maria can administer Distributor X through Partner A
```

When Distributor X transfers from Partner A to Partner B:

- Partner A’s inherited access ends at the transfer effective time.
- Partner B’s inherited access begins.
- Direct Distributor X memberships remain unchanged.
- No identity or membership is copied or recreated.

Authorization and audit records must retain the access path. For example, an event should be able to state that Maria published a card through inherited Partner Admin access from Partner A, rather than through direct Distributor membership.

#### Distributor Transfer Workflow

A distributor transfer is an explicit, audited workflow rather than a direct update to a `partner_id` field.

```text
Draft
  → Requested
  → Source approved
  → Target approved
  → Scheduled
  → Executing
  → Completed

Requested or Scheduled → Cancelled
Executing              → Failed
```

At execution time, the system must atomically:

1. Lock the distributor and its active governance relationship.
2. Confirm that no other active transfer exists.
3. Close the source partner relationship.
4. Create the target partner relationship.
5. Update any optimized current-partner pointer.
6. Recalculate entitlements.
7. Invalidate inherited authorization caches.
8. Reassign pending operational work where required.
9. Write an immutable audit event.
10. Queue integrations and notifications through an outbox.
11. Commit the idempotent database transaction.
12. Perform external mCards work asynchronously.

A platform-level override may bypass one or both partner approvals only when the business rules permit it, and the override must be audited.

#### Record Ownership and Historical Visibility

| Record class | Ownership rule | Transfer behavior |
|---|---|---|
| **Partner-owned** | Retains `partner_id`. Examples include partner applications, landing pages, members, partner entitlements, billing, integrations, and moderation policies. | Remains with the original partner. |
| **Distributor-owned** | Stores `distributor_id` only. Examples include card and site configuration, distributor team, cardholders, campaigns, perks, messages, and distributor audit history. | Moves operationally with the distributor without rewriting records. |
| **Historical events** | Stores immutable `distributor_id`, `attributed_partner_id`, and `occurred_at`. Examples include transactions, deliveries, published versions, exports, balance adjustments, and integration events. | Preserves which partner governed the distributor when the event happened. |

The recommended default history policy is:

- The source partner retains read-only access to activity created during its governance period.
- The source partner loses access to current configuration and new activity.
- The target partner receives current operational access.
- The target partner receives earlier history only when the transfer agreement allows it.
- Direct distributor members retain full operational continuity.
- Platform administrators retain audited access.
- Sensitive cardholder data follows current operational need; historical governance may justify aggregate reporting without continued access to current cardholder PII.

#### Entitlements and Transfer Preflight

Every entitlement must declare both its source—platform, partner, or distributor—and its transfer behavior—retain, revoke, inherit from target, or requires review.

- Platform entitlements remain.
- Distributor-purchased entitlements normally remain, subject to contract.
- Source-partner entitlements end.
- Target-partner entitlements are applied.
- Incompatible features are disabled or marked `pending_resolution`; they are never silently deleted.
- A preflight blocks the transfer when an entitlement mismatch would break published functionality.

The transfer preflight also checks target-partner status and capacity, slug and external-ID conflicts, billing compatibility, pending moderation, scheduled campaigns, active exports or balance operations, invitations, mCards connectivity, data residency, and contractual restrictions.

During execution, mutable external synchronization may be paused briefly, queued jobs must be drained or reassigned, source-owned approvals must be cancelled, unpublished content may need review under the target partner’s policy, and both partner teams plus distributor owners must be notified.

#### Route Context and Required Invariants

Distributor URLs must not encode the governing partner. The current global distributor route is therefore compatible with transfers:

```text
/networks/{distributorSlug}/admin
```

The server resolves the active governance relationship. Partner-scoped APIs return the distributors governed by that partner at the requested time, while organization and distributor APIs should use stable IDs.

The persistence and authorization layers must enforce these invariants:

- A distributor has at most one active governing partner.
- A user has at most one active membership per organization.
- A membership may contain multiple compatible role templates.
- Direct distributor membership does not depend on the governing partner.
- Inherited access requires both an active Partner membership and an active governance relationship.
- Completed transfers are immutable.
- Historical partner attribution is immutable.
- Organization deletion is archival, not cascading.
- A transfer never changes the distributor’s organization ID.

This model supports unlimited organization memberships, safe distributor transfers, historical reporting, and tenant isolation without duplicating user identities or rewriting distributor-owned data.

## 3. Product Features & Functional Education

The product should explain its model in terms of the connected surfaces and the lifecycle that joins them, rather than in terms of a single industry vertical.

### 3.1 What Is a Branded Card Network?

A branded card network is a partner-governed collection of distributor programs. Each distributor receives its own identity, card, public acquisition page, admin workspace, benefits, app configuration, cardholder base, and activity reporting. The partner preserves centralized governance, permissions, moderation, and portfolio reporting across those distributor programs.

### 3.2 How It Works

- **Acquire distributors:** The partner public site captures applications or routes prospects into self-service onboarding.
- **Provision programs:** A Partner Admin or prospect defines distributor identity, brand, card, modules, benefits, and app composition.
- **Hand off operations:** The distributor owner accepts an invitation and completes a visible launch checklist.
- **Publish acquisition surfaces:** Partner and distributor sites use shared configuration to present branded public experiences and signup pages.
- **Acquire cardholders:** End users submit contact details, complete prototype verification, and receive a digital-card record.
- **Operate the program:** Distributor Admins manage cardholders, campaigns, benefits, currency, app modules, transactions, analytics, team access, and history.
- **Govern the network:** Partner Admins moderate changes, manage distributor states, inspect portfolio activity, and control organization access.
- **Connect mCards services:** Server-side clients and proxy routes support mCards authentication, locations, cards, campaigns, cardholder search and activity, and currency balances when the required services are configured.

### 3.3 Feature Matrix

| Feature | Current function | User or operator value | Current state |
|---|---|---|---|
| **Partner public site** | Explains the network offer and routes organizations to application or onboarding. | Creates a reusable distributor-acquisition surface. | Interactive prototype |
| **Distributor application** | Captures organization, contact, and desired vertical and adds the record to the pipeline. | Gives prospects a low-friction entry path. | Browser-backed prototype |
| **Distributor pipeline** | Combines applications and distributors in searchable table and Kanban views across launch stages. | Makes portfolio state and next actions visible. | Interactive prototype |
| **Application detail** | Previews proposed profile, card, benefits, capabilities, and locked pre-launch operations. | Supports an informed launch decision. | Interactive prototype |
| **Provisioning wizard** | Configures identity, card, features, benefits, custom currency, eligibility, and launch review. | Produces a coherent distributor package without engineering work. | Browser-backed prototype |
| **Partner dashboard** | Shows distributor, cardholder, volume, and application metrics with shortcuts and recent records. | Provides a network command center. | Fixture-backed UI |
| **Moderation queue** | Filters proposed changes, compares current and proposed values, and records approve or reject decisions. | Preserves partner governance across distributor-controlled content. | Interactive prototype |
| **Network analytics** | Calculates portfolio growth, volume, acquisition, status mix, and top distributors. | Helps partners understand network performance. | Fixture-backed UI |
| **Network ledger** | Searches and inspects transactions across distributors. | Centralizes operational visibility. | Fixture-backed UI |
| **Organization user management** | Invites users, assigns roles and scopes, edits access, and manages invitation lifecycle. | Supports delegated operations with explicit boundaries. | Interactive prototype |
| **Multi-organization membership and transfers** | Defines organization-scoped roles, direct and inherited access, stable distributor identity, transfer approvals, historical attribution, and entitlement reconciliation. | Allows one identity to work across organizations and lets distributors change governing partners safely. | Latest target specification; not implemented |
| **Invitation claim** | Presents and accepts a tokenized Distributor Admin invitation. | Provides a clear owner handoff. | Fixture-backed flow |
| **Distributor launch overview** | Shows shortcuts, onboarding progress, outstanding tasks, and recent activity. | Guides Distributor Admins toward launch readiness. | Interactive prototype |
| **Card designer** | Edits label, last four digits, visual treatment, and terms with a live card preview. | Keeps the card aligned with distributor branding. | Browser-backed prototype |
| **Partner and distributor site builder** | Edits homepage and application/signup pages, section visibility and order, reusable content, assets, and theme with responsive previews. | Lets operators create branded acquisition pages without code. | Interactive prototype; production publishing is not wired |
| **Public distributor site** | Renders distributor brand, card, configured content, terms, benefits, and signup calls to action. | Gives every distributor a dedicated acquisition surface. | Interactive prototype |
| **Cardholder signup** | Captures contact details, simulates email verification, creates a cardholder record, and issues a prototype card. | Demonstrates the complete acquisition handoff. | Browser-backed prototype |
| **Cardholder management** | Searches, inspects, creates, and invites cardholders or vertical-specific members. | Supports day-to-day audience operations. | Browser-backed prototype |
| **App and landing configuration** | Edits public copy, CTA language, theme colors, and sections with a public preview. | Keeps the customer-facing experience on brand. | Browser-backed prototype |
| **App Marketplace** | Selects entitled apps including Giving, Rewards, Partners, Discounts, Updates, Wallet, QR Pay, and Boosts. | Lets each distributor shape its supporter experience. | Interactive preview configuration |
| **Cardholder app** | Displays branded card, balances, points, QR action, recent activity, and basic navigation. | Provides a coherent end-user program view. | Interactive preview |
| **Benefits and perks** | Configures campaign benefits, offers, cashback, loyalty, points, and merchant eligibility. | Adapts program value to each vertical and audience. | Interactive prototype |
| **Custom currency** | Defines a branded currency, earn rules, welcome bonus, sample math, and boosted offers. | Gives distributors a differentiated rewards model. | Browser-backed prototype; API client foundations exist |
| **Promotion hub** | Imports a contact file, visualizes conversion, and exposes campaigns and lifecycle journeys. | Connects audience acquisition to activation. | Interactive prototype |
| **One-time campaigns** | Creates and reviews email, SMS, and push campaign drafts and engagement summaries. | Supports timely announcements and promotions. | UI prototype; external delivery is not wired |
| **Automated journeys** | Provides welcome, activation, win-back, invitation reminder, impact, new-benefit, loyalty, and card-expiry templates. | Gives operators reusable cardholder-lifecycle playbooks. | Interactive workflow preview |
| **Campaign management** | Creates and edits campaigns, goals, dates, categories, status, visibility, and audience-oriented summaries. | Supports vertical-specific engagement and fundraising use cases. | Browser-backed prototype |
| **Activity ledger** | Searches and filters earn, purchase, and redemption activity by merchant and anonymous cardholder. | Supports operational review while avoiding unnecessary cardholder identity exposure. | Fixture-backed UI |
| **Distributor analytics** | Shows member growth, activity, volume, and program-health breakdowns using vertical-aware language. | Gives each distributor a focused performance view. | Fixture-backed UI |
| **Audit history** | Lists configuration and operational events. | Improves accountability and troubleshooting. | Fixture-backed UI |
| **Network and distributor settings** | Shows identity, owner, slug, vertical, branding, and operational defaults. | Keeps tenant configuration discoverable. | Current UI, partially editable by surface |
| **Portal authentication and recovery** | Provides partner/distributor portal selection, role-protected layouts, safe redirects, session foundations, and password reset. | Separates administrative contexts and supports secure account recovery. | Application foundation with configurable prototype bypass |
| **mCards integrations** | Proxies Management API requests for locations, cards, campaigns, and cardholders; provides SSO and Currency API clients. | Connects the builder to mCards systems of record when configured. | Server integration foundation |

## 4. Training Modules & User Enablement

The current product does not contain a standalone learning center or a mandatory end-user tutorial. Enablement is embedded in the operating experience through guided workflows, previews, templates, status language, and contextual instructions.

### 4.1 Guided Product Walkthroughs

#### Module 1: Understand the Network Model

- Explain the relationship between the Partner, its Partner Admins, each Distributor and its Distributor Admins, the public site, signup, and cardholder app.
- Use the Partner Admin dashboard and distributor pipeline to show how an application becomes a live program.
- Clarify partner-governed access versus direct distributor membership.

#### Module 2: Provision a Distributor

- Follow the five-stage Identity, Card, Features, Benefits, and Review wizard.
- Use the live card and app previews to explain how configuration changes propagate.
- Finish by opening the newly provisioned distributor’s admin, public site, signup, and app surfaces.

#### Module 3: Complete Distributor Launch

- Use the distributor overview checklist to identify incomplete setup.
- Configure the card, public site, app modules, benefits, and team.
- Use preview controls before treating a surface as launch-ready.

#### Module 4: Acquire and Activate Cardholders

- Demonstrate public signup, contact verification, prototype card issuance, and the resulting cardholder record.
- Import a contact list and explain the conversion funnel from contact to invited, signed up, cardholder, and paying.
- Select a premade lifecycle journey or prepare a one-time campaign.

#### Module 5: Operate and Govern

- Review cardholder records, transactions, anonymous activity, analytics, and history.
- Demonstrate moderation by comparing a current value with a proposed change and approving or rejecting it.
- Explain how Partner Admin and Distributor Admin roles change available actions.

### 4.2 Ongoing In-Product Enablement

The existing application supports continuous learning through:

- Page-level titles and descriptions that explain each workspace’s purpose.
- Step names, progress indicators, and completion states in onboarding.
- Immediate card, site, and app previews.
- Visible locked states for capabilities that become available only after launch.
- Status badges for applications, distributors, invitations, memberships, campaigns, moderation requests, cards, and activity.
- Empty states and validation messages that explain required next actions.
- Role-aware disabled states when the current user can inspect but cannot edit.
- Vertical-aware terminology that translates generic platform concepts into each distributor’s operating language.
- Premade automated journeys that teach common lifecycle patterns through editable examples.
- Sample earning math and cardholder previews for custom-currency configuration.
- Search and filters across pipelines, users, moderation, cardholders, campaigns, and transaction activity.
- Success and error notifications for prototype actions such as invitations, campaign drafts, imports, and saved settings.

## 5. Help Systems & Support Infrastructure

### 5.1 Current Support Architecture & Layout Philosophy

There is no standalone `support.mcards.com` help-center implementation in the current repository. Help is currently contextual and distributed across the product rather than hosted in a searchable knowledge base.

The current support model relies on:

- Descriptive page headers and section-level guidance.
- Guided onboarding and visible progress.
- Live previews that make configuration outcomes observable.
- Validation, toasts, empty states, disabled states, and locked-state explanations.
- Search and filtering for operational investigation.
- Audit history, moderation details, and invitation status for administrative troubleshooting.
- Password-reset and invitation-claim flows for account access issues.
- The repository README and product specifications for technical and architectural guidance.

### 5.2 Branded and Role-Aware Interface

All administrative and public experiences preserve context through the active network or distributor identity.

- Partner Admin navigation centers the partner network and portfolio-level tools.
- Distributor Admin navigation adopts the distributor name, brand, vertical terminology, and entitled modules.
- Public pages and app previews use distributor-specific colors, card design, copy, benefits, and calls to action.
- Role checks determine whether a user can edit, moderate, export, invite, or only inspect.
- The account menu, portal selection, callback routing, and invitation destination keep users in the correct operational context.

```text
┌──────────────────────────────────────────────────────────────────┐
│ Partner Admin                              [Account / Role]       │
├──────────────────────────────────────────────────────────────────┤
│ [Partner or Distributor Identity]  Contextual navigation         │
│                                                                  │
│ Page purpose and current status                                  │
│ [Primary action] [Preview] [Search / Filter]                     │
│                                                                  │
│ Guided content, live state, validation, and next actions         │
└──────────────────────────────────────────────────────────────────┘
```

### 5.3 Foundational Knowledge Base Tree

If the current product is documented in a formal help center, the initial information architecture should mirror the capabilities already present. This tree is a documentation map, not a claim that these articles have already been published.

#### Cluster 1: Access, Invitations, and Roles

- _Article:_ Choosing the Partner Admin or Distributor Admin portal.
- _Article:_ Accepting, resending, revoking, and troubleshooting organization invitations.
- _Article:_ Understanding partner roles, distributor roles, direct access, and governed-distributor scope.
- _Article:_ Resetting a password and returning to the originally requested page.
- _Article:_ Using mCards WebView SSO and resolving an invalid session.

#### Cluster 2: Distributor Applications and Launch

- _Article:_ Submitting and reviewing a distributor application.
- _Article:_ Understanding every distributor pipeline stage.
- _Article:_ Provisioning a distributor through Identity, Card, Features, Benefits, and Review.
- _Article:_ Completing the distributor launch checklist.
- _Article:_ Understanding pre-launch locked states and launch readiness.

#### Cluster 3: Brand, Card, Site, and App Configuration

- _Article:_ Designing a distributor card and managing card terms.
- _Article:_ Editing partner and distributor sites, signup pages, sections, content blocks, and themes.
- _Article:_ Previewing desktop and mobile layouts.
- _Article:_ Selecting entitled modules in the App Marketplace.
- _Article:_ Understanding which configuration powers the public site, signup flow, and app preview.

#### Cluster 4: Benefits, Currency, and Cardholder Growth

- _Article:_ Configuring cashback, loyalty, points, merchants, and merchant categories.
- _Article:_ Creating a branded currency and setting earning rules and boosted offers.
- _Article:_ Importing contacts and understanding the conversion funnel.
- _Article:_ Creating email, SMS, and push campaign drafts.
- _Article:_ Selecting and adapting automated lifecycle journeys.

#### Cluster 5: Cardholders, Activity, and Reporting

- _Article:_ Creating, inviting, searching, and reviewing cardholders.
- _Article:_ Understanding signup verification and prototype card issuance.
- _Article:_ Searching the transaction ledger and filtering earn, purchase, and redemption activity.
- _Article:_ Understanding anonymous cardholder identifiers in the activity ledger.
- _Article:_ Reading partner and distributor analytics.
- _Article:_ Using audit history to investigate configuration changes.

#### Cluster 6: Governance and mCards Integrations

- _Article:_ Reviewing and deciding moderation requests.
- _Article:_ Managing network-level and distributor-level settings.
- _Article:_ Configuring mCards Management API authentication and proxy endpoints.
- _Article:_ Working with mCards locations, cards, campaigns, cardholders, and activity APIs.
- _Article:_ Configuring Currency API balance, increment, update, and conversion operations.

### 5.4 Current Implementation Boundary

The repository is a hybrid of application foundations and high-fidelity prototype workflows.

#### Present as application foundations

- Next.js application structure and protected route layouts.
- Better Auth, session, account, verification, invitation, password-reset, and role foundations.
- Drizzle and PostgreSQL authentication schema foundations.
- Supabase client and server helpers.
- mCards SSO, Management API, and Currency API client foundations.
- Server proxy routes for authentication, locations, cards, campaigns, and cardholder lookup.

#### Present primarily as interactive prototype behavior

- Distributor applications and pipeline state.
- Distributor provisioning and cross-surface launch previews.
- Card, site, app, benefits, custom-currency, campaign, and marketplace configuration.
- Moderation decisions, organization-user management, and many invitation actions.
- Cardholder signup and issuance.
- Analytics, ledgers, audit history, and operational metrics.
- Contact imports, one-time campaigns, and automated journeys.

These workflows commonly use fixtures, React state, and browser `localStorage`. They demonstrate intended behavior but should not be described as durable multi-user production operations.

#### Not currently implemented as production capabilities

- KYC or identity-provider integration.
- Real bank-account connection or regulated account opening.
- Physical-card ordering, shipment, activation, or replacement.
- Production Apple Wallet or Google Wallet pass issuance.
- Real email, SMS, or push campaign delivery.
- Production contact-source synchronization.
- Durable, versioned site publishing, custom domains, DNS automation, or rollback.
- A searchable hosted help center or native learning-content library.
- Production transaction settlement, dispute, fraud, or chargeback workflows.
- Organization-scoped membership resolution, membership-driven organization switching, inherited-access evaluation, and the audited distributor-transfer workflow described in Section 2.6.

This boundary should be preserved in product education, demos, sales material, and support content until each prototype workflow is connected to its production system of record.
