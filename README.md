# mCards Starter

Boilerplate for building mCards apps with Next.js 16, React 19, BetterAuth, Drizzle, Supabase, and Vercel AI SDK.

## Create a New Project

**Option 1 — Local copy (quickest)**

```bash
cp -r mcards-starter my-app
cd my-app
./scripts/setup.sh
```

**Option 2 — `create-next-app`**

```bash
npx create-next-app my-app --example https://github.com/yourorg/mcards-starter
cd my-app
./scripts/setup.sh
```

**Option 3 — degit (no git history)**

```bash
npx degit yourorg/mcards-starter my-app
cd my-app
./scripts/setup.sh
```

**Option 4 — GitHub "Use this template" button**

Click "Use this template" on the repo page, clone your new repo, then:

```bash
cd my-app
./scripts/setup.sh
```

The setup script will:
1. Rename the project in `package.json`
2. Create `.env.local` from the template
3. Install dependencies
4. Initialize a fresh git repo with an initial commit

## Quick Start (manual)

```bash
npm install
cp .env.local.example .env.local
# Edit .env.local with your credentials
npm run db:push
npm run dev
```

## Tech Stack

- **Framework**: Next.js 16, React 19, TypeScript
- **Styling**: Tailwind v4, shadcn/ui (New York)
- **Database**: Supabase PostgreSQL + Drizzle ORM
- **Auth**: BetterAuth + mCards SSO
- **AI**: Vercel AI SDK + AI Gateway + OpenAI
- **State**: TanStack React Query

## Project Structure

```
app/
  (auth)/           Auth pages (login, register)
  (app)/            Protected pages (dashboard)
  api/
    auth/[...all]/  BetterAuth catch-all
    mcards/         mCards API proxy routes
components/
  ui/               shadcn/ui components
lib/
  ai/               AI SDK integration
  auth/             SSO plugin, session helpers
  db/               Drizzle schema, queries
  mcards/           Management & Currency API clients
  supabase/         Supabase clients
```

## mCards Integration

### SSO (WebView)
When loaded inside the mCards WebView, the proxy automatically detects the Bearer token and creates a session via `/api/auth/mcards-sso/callback`.

### Management API
Server-side client for cardholders, cards, locations, and campaigns. Uses Auth0 password grant with automatic token caching.

### Currency API
HMAC-authenticated client for balance queries, updates, increments, and conversions.

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start dev server |
| `npm run build` | Production build |
| `npm run type-check` | TypeScript check |
| `npm run db:generate` | Generate migrations |
| `npm run db:migrate` | Run migrations |
| `npm run db:push` | Push schema to DB |
| `npm run db:studio` | Open Drizzle Studio |
