# mCards Network Builder

A Next.js 16 application for launching and operating branded mCards networks. The app includes partner operations, individual network administration, public acquisition pages, and a cardholder experience.

## Quick start

```bash
npm install
cp .env.local.example .env.local
# Fill in the database and auth values in .env.local
npm run db:push
npm run dev
```

The application uses React 19, TypeScript, Tailwind CSS, Better Auth, Drizzle, and Supabase PostgreSQL.

## Entry and auth flows

| Audience | Sign-in route | Default destination | Accepted role |
|---|---|---|---|
| Cardholder | `/` | `/networks/nova-market/app` | `user` |
| Partner Admin | `/partner-admin` | `/networks/admin` | `partner_admin` or legacy `admin` |
| Network Admin | `/network-admin` | `/networks/nova-market/admin` | `network_admin` |

All three entry screens share the same responsive auth flow. Cardholders can create their own accounts; admin accounts are invitation-only. Protected URLs retain their requested URL through `callbackUrl`, and server layouts enforce role access after the session is resolved.

Password recovery uses Better Auth. Set `AUTH_EMAIL_WEBHOOK_URL` to an endpoint that accepts the following JSON payload:

```json
{
  "template": "password-reset",
  "to": "person@example.com",
  "name": "Person Name",
  "resetUrl": "https://example.com/api/auth/reset-password/..."
}
```

If `AUTH_EMAIL_WEBHOOK_TOKEN` is set, it is sent as a Bearer token. In local development without a webhook, the reset URL is written to the server console.

## Route structure

```text
app/
  page.tsx                         Cardholder sign-in and registration
  partner-admin/                   Partner Admin sign-in
  network-admin/                   Network Admin sign-in
  reset-password/                  Shared password reset completion
  invitations/[token]/             Network Admin invitation claim
  networks/
    admin/                          Partner Admin workspace
    sign-up/                        Public partner application flow
    [distributor]/                  Public network landing page
      sign-up/                      Cardholder acquisition flow
      app/                          Protected cardholder app
      admin/                        Protected Network Admin workspace
  api/
    auth/[...all]/                 Better Auth endpoints
    mcards/                        mCards API proxy routes

components/
  auth/                            Shared portal auth and account controls
  admin/                           Partner and network administration UI
  app-preview/                     Cardholder app previews
  cardholder/                      Cardholder onboarding UI
  distributor/                     Network configuration tools
  public/                          Public landing experiences
  shared/                          Shared product components

lib/network-builder/               Domain routes, services, fixtures, and permissions
```

## Roles

New accounts default to `user`. Assign admin roles in the `users.role` column:

- `partner_admin` manages all networks and may open individual network workspaces.
- `network_admin` manages an individual network workspace.
- `admin` is retained as a legacy alias for Partner Admin access.

The role column is already a `varchar`, so promoting existing users does not require a database schema migration.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Create a production build |
| `npm run lint` | Run ESLint |
| `npm run type-check` | Run TypeScript without emitting files |
| `npm run db:generate` | Generate Drizzle migrations |
| `npm run db:migrate` | Apply Drizzle migrations |
| `npm run db:push` | Push the schema to the configured database |
| `npm run db:studio` | Open Drizzle Studio |

## mCards integration

When the application is opened inside the mCards WebView, the proxy can exchange a Bearer token for a Better Auth session through `/api/auth/mcards-sso/callback`. Management and Currency API clients live under `lib/mcards/`; configure their endpoints and credentials in `.env.local`.
