# Project Changelog

This changelog summarizes the complete Git history of the project from its inception. The repository currently contains nine commits, all dated July 15, 2026.

## July 15, 2026

### Initial project implementation (`daf6124`)

- Created the Next.js application and its TypeScript, ESLint, PostCSS, and environment configuration.
- Added the initial database layer with Drizzle schemas and query helpers.
- Integrated Better Auth, Supabase helpers, and mCard SSO/authentication.
- Added mCard API endpoints for authentication, campaigns, cardholders, cards, and locations.
- Built the original v1 authentication, dashboard, live-preview, and page-builder experience.
- Introduced the larger v2 network-builder prototype.
- Added network administrator, distributor administrator, public distributor, cardholder signup, and invitation flows.
- Built network landing-page and site-building tools.
- Added distributor onboarding, configuration, campaigns, benefits, card design, cardholder management, features, messages, teams, transactions, analytics, and settings.
- Added network-level distributor management, applications, moderation, users, transactions, analytics, and settings.
- Created reusable UI components, application shells, previews, fixtures, permissions, routing, and prototype state management.
- Added AI-provider configuration and the initial setup script.
- Added project documentation and environment setup instructions.

### Public-site custom-domain specification (`7602802`)

- Documented the proposed custom-domain system for public distributor and network sites.
- Covered domain ownership, DNS verification, routing, TLS and certificate handling, operational workflows, security, and rollout considerations.

### Promoted v2 into the primary application (`072403f`)

- Removed the `/v2` prefix and made the network-builder experience the main application.
- Removed the obsolete v1 application, authentication pages, and original v1 page builder.
- Reorganized `components/v2` and `lib/v2` into primary `components` and `lib/network-builder` modules.
- Added dedicated network-admin and partner-admin portal entry points.
- Introduced portal-aware authentication and role-based authorization flows.
- Added account-menu and password-reset experiences.
- Added protected layouts for network admin, distributor admin, and distributor app areas.
- Updated routing, middleware/proxy behavior, environment configuration, styles, and README documentation.

### Backend and organization-management specifications (`dcae366`)

- Added a backend architecture specification.
- Added a specification for distributor transfers and multi-organization membership.
- Documented expected data models, permissions, service boundaries, migration considerations, and operational workflows.

### Simplified portal authentication (`fa4691a`)

- Consolidated the separate network-admin and partner-admin login entry points into a simpler portal-auth experience.
- Reduced the portal authentication component substantially.
- Added centralized authentication configuration.
- Introduced a prototype-mode authentication bypass.
- Updated protected layouts, account menus, password reset, routing, middleware/proxy rules, and application-shell behavior.

### Distributor promotion hub (`133fb1d`)

- Replaced the standalone messages section with a unified promotion hub.
- Added promotion overview, one-time campaign, and customer-journey areas.
- Added dedicated campaign and journey routes.
- Built a new promotion-hub interface and one-time campaign component.
- Updated distributor navigation, routes, profiles, and dashboard links to support the new structure.

### Distributor app and benefits setup improvements (`a65d8c0`)

- Significantly expanded the distributor creation wizard.
- Refined distributor app configuration and benefit/perk setup.
- Added more comprehensive setup controls and improved the onboarding workflow.

### Expanded network and distributor administration (`ff8acc6`)

- Added a distributor launch overview with richer operational status and setup information.
- Added custom-currency management.
- Added distributor activity-ledger functionality.
- Expanded distributor cardholder, benefits, team, transaction, feature, and dashboard workflows.
- Introduced organization-level user and invitation management.
- Added a reusable transactions manager.
- Added a full moderation-management interface.
- Reworked the distributor application pipeline and introduced individual application-detail pages.
- Expanded distributor detail pages and added reusable detail tabs.
- Improved network analytics, users, transactions, moderation, and account-menu experiences.
- Extended fixtures, distributor profiles, service functions, navigation, and routes.
- Added specifications for batch organization-user invitations.
- Added a comprehensive site-builder architecture and publishing specification.
- Added supporting package dependencies.

### Authentication-disablement fix (`3828b76`)

- Corrected behavior when authentication is disabled for prototype or development use.
- Updated the auth API route to handle disabled-auth mode safely.
- Adjusted network-admin, distributor-admin, and distributor-app layouts accordingly.
- Updated the root-page routing behavior so the application remains accessible when authentication is bypassed.
