# Company Farewell Awards

A full-stack Company Nomination Award application built with **TanStack Start**, **Neon PostgreSQL + Drizzle ORM**, **Clerk Authentication (Google OAuth + Organization-gated Admin)**, **shadcn/ui**, and **Alchemy.run** (Cloudflare Workers deployment).

---

## Features

- **Typeform-Style Nomination Experience**: One-question-at-a-time ballot flow with progress tracking, keyboard shortcuts (`A`–`Z`, `Enter`, arrow navigation), search filtering, and a final review step before locking in selections.
- **Cascading Division → Person Single-Choice Voting**: Voters first select their own division during onboarding, then nominate exactly **one person per active award category** by picking the nominee's division and person.
- **Atomic One-Time Submission Lock**: Submitting a ballot atomically claims `session_voters.has_submitted = false -> true` (per session) on the server before inserting `session_nominations`, preventing duplicate submissions and rendering a read-only submission receipt afterward.
- **Multi-Session Management + Reusable Libraries**: Divisions, people and award categories live in reusable libraries. Each **session** picks which divisions and categories take part (`session_divisions`, `session_categories` with per-session order, enabled toggle and tie-breaker). Exactly one session can be **active** (enforced by a partial unique index); voters only ever see the active session, and with every session deactivated they see a "no session is live" page. Admins create, edit, duplicate (reuse setup), activate/deactivate and delete sessions from `/admin?session=<id>`.
- **3-Tier Grading & Tie-Breaker Engine**:
  1. **Tier 1 — Total Votes (`most_votes`)**: Nominee with the highest total vote count wins.
  2. **Tier 2 — Cross-Division Votes (`cross_division_tiebreak`)**: If tied on total votes, the nominee with more votes cast by voters from *other* divisions (`voter_division_id !== nominee_division_id`) wins.
  3. **Tier 3 — Admin Tie-Breaker (`admin_tiebreak` / `pending_admin_tiebreak`)**: If still tied on both total and cross-division votes, an admin selects the winner from the tied finalists in `/admin` with an optional note. Stale tie-breaker selections are automatically ignored if standings change.
- **Locked & Scheduled Results Reveal (`/results`)**: Per session, results are either shared with **Everyone** (gated on the server until an admin opens them or the scheduled `resultsRevealAt` passes; voters see a countdown meanwhile) or presented on the **Big Screen (Admin Only)**, where voters only get a "presented live" notice. In both locked states **zero winner, nominee, or vote breakdown fields are returned by the server**.
- **Typeform-Style Results Presentation**: `/results` shows one award per slide with a top progress bar, `N →` title, a big winner centerpiece and a bottom-right `1 / 5 ▲ ▼` dock. Admin big-screen mode (`/results?session=<id>&present=1`) hides each winner until **Reveal** (`Space` / `Enter` / `R`) and adds a full-screen toggle (`F`) that hides the app header.
- **Clerk Organization-Gated Admin Panel (`/admin`)**: Every admin server function enforces `requireAdmin()`, allowing authorized committee members to manage event settings, voting/results reveal controls, divisions, people (including bulk line-by-line import), active categories, live vote tallies, and tie-breaker resolutions.
- **System / Light / Dark Theme Switcher**: Supports `system`, `light`, and `dark` modes with a pre-hydration theme script to prevent flash of unstyled content.

---

## Tech Stack

- **Framework**: TanStack Start + TanStack Router + React 19 + Vite 8
- **UI**: shadcn/ui (`new-york` style, Radix UI, Lucide icons) + Tailwind CSS v4
- **Auth**: Clerk (`@clerk/tanstack-react-start`, Google OAuth SSO, Clerk Organizations)
- **Database**: Neon Serverless PostgreSQL (`@neondatabase/serverless`) + Drizzle ORM (`drizzle-orm`, `drizzle-kit`)
- **Deployment / IaC**: Alchemy.run (`alchemy`, `@alchemy.run/cloudflare`, optional `@alchemy.run/neon`)

---

## Prerequisites

- **Node.js 24+**
- **Bun 1.3+**

> **Windows `nvm` Note**: If your default system `node` is older than v24 (for example, v16), switch to Node 24 before running commands or prepend your Node 24 binary directory to `PATH`:
>
> ```powershell
> nvm use 24
> # Or for the current PowerShell session:
> $env:PATH = "$env:APPDATA\nvm\v24.20.0;" + $env:PATH
> ```

Install dependencies:

```bash
bun install
```

---

## Environment Variables

Copy `.env.example` to `.env` and populate the values:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Neon PostgreSQL **pooled** (`-pooler`) connection string for serverless app runtime (e.g. `postgresql://user:password@ep-example-123456-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require`). |
| `DIRECT_DATABASE_URL` | Optional | Neon **direct (unpooled)** connection string used only by `drizzle-kit` (`db:push` / `db:generate`). Falls back to `DATABASE_URL` if unset. |
| `VITE_CLERK_PUBLISHABLE_KEY` | Yes | Clerk Publishable Key (`pk_test_...` locally, `pk_live_...` in production) from **Clerk Dashboard → API Keys**. |
| `CLERK_SECRET_KEY` | Yes | Clerk Secret Key (`sk_test_...` locally, `sk_live_...` in production) from **Clerk Dashboard → API Keys**. |
| `ADMIN_CLERK_ORG_IDS` | Optional | Comma-separated list of Clerk Organization IDs or slugs granted Admin access (e.g. `org_2abc123456,committee-admins`). Note: Clerk Production issues new `org_...` IDs. If left empty, **any** authenticated member of **any** Clerk Organization in this Clerk application is granted Admin access. |

> If required variables are missing, the app boots cleanly into an interactive **Setup Checklist** screen showing which keys still need to be configured.

---

## Clerk Dashboard Setup Checklist

Follow these steps in the [Clerk Dashboard](https://dashboard.clerk.com/) to match the app's security model:

1. **Google-Only Authentication**:
   - Go to **Configure → SSO connections** (Social Connections) and enable **Google**.
   - Under **User & authentication → Email, phone, username**, disable Email/Password and any other providers so employees sign in exclusively with Google.
2. **Organizations (Admin-Only Gating)**:
   - Go to **Configure → Organization settings** and enable **Organizations**.
   - **CRITICAL**: Explicitly **DISABLE "Allow users to create organizations"**. This app intentionally omits all Clerk organization-creation UI, and disabling self-service creation in Clerk ensures regular voters cannot create an organization to grant themselves admin access.
3. **Create Your Admin Organization**:
   - In the Clerk Dashboard under **Organizations**, create your committee organization (e.g., `Award Committee` / slug `committee-admins`) and invite/add your admin team members.
   - *(Recommended)* Copy the Organization ID (`org_...`) or slug into `ADMIN_CLERK_ORG_IDS` in `.env` for explicit allowlisting.
4. **Redirect / Callback URLs**:
   - Google OAuth uses `/sso-callback` as the redirect callback route (and returns signed-in users to `/`, with `/sign-in` as the sign-in route).
   - If you configure allowed redirect URLs or custom OAuth credentials in Clerk / Google Cloud Console, ensure your domain's `/sso-callback` route is permitted (e.g. `http://localhost:5173/sso-callback` locally and `https://<your-domain>/sso-callback` in production).

---

## Neon PostgreSQL Setup

1. Create a PostgreSQL database in [Neon](https://neon.tech/) and copy the connection string into `DATABASE_URL` in `.env`.
2. Push the Drizzle schema (`src/db/schema.ts`) to your Neon database:

   ```bash
   bun run db:push
   ```

   *(If you prefer versioned SQL migrations, you can generate them into `./drizzle` with `bun run db:generate`.)*

   > **Upgrading from the single-event schema:** the session model replaces `event_settings`, `voter_profiles`, `nominations` and the per-category `is_active`/tie-break columns with `sessions`, `session_divisions`, `session_categories`, `session_voters` and `session_nominations`. `db:push` will ask to drop the old tables (existing ballots are not migrated). On first request with an empty `sessions` table the app creates a default active session with the whole library attached.

3. *(Optional)* Seed sample data (5 reusable divisions, 15 nominees, 4 reusable award categories, and a default active session linking them — safe to re-run idempotently):

   ```bash
   bun run db:seed
   ```

---

## Local Development & Testing

Start the local development server:

```bash
bun run dev
```

Run verification commands:

```bash
# Run the unit test suite (grading, tie-breakers, schedule reveal, env/format helpers)
bun test

# Run TypeScript typechecking across app, server, DB, Vite, Drizzle, and Alchemy config
bunx tsc --noEmit
# (or: bun run typecheck)

# Build client + SSR production bundles
bun run build
```

---

## Production Deployment (Vercel + Neon Prod + Clerk Prod)

This app builds with **Nitro** (`nitro/vite` in [`vite.config.ts`](./vite.config.ts)) and pins Node.js `24.x` via `package.json`, allowing zero-config deployment to **Vercel Functions (Fluid Compute)** using [`vercel.json`](./vercel.json).

### 1. Neon Production Database

1. Create a dedicated **Production** Neon project or a `production` branch in the [Neon Console](https://console.neon.tech/).
2. Copy both connection strings from Neon:
   - **Pooled** URL (hostname contains `-pooler`) → set as `DATABASE_URL` in Vercel.
   - **Direct (unpooled)** URL → optionally use as `DIRECT_DATABASE_URL` locally when running Drizzle pushes/migrations.
3. Push the schema to Neon Production from your terminal (PowerShell example):

   ```powershell
   $env:DIRECT_DATABASE_URL = "postgresql://...unpooled-prod-url..."
   bun run db:push
   ```

   *(Do **not** run `bun run db:seed` against Production unless you want the sample dummy divisions, people, and categories inserted into your live database.)*

### 2. Clerk Production Instance

> **Custom Domain Requirement:** Clerk Production instances **cannot** run on shared `*.vercel.app` subdomains. You must attach a custom domain you own (or switch back to Clerk Development keys `pk_test_` / `sk_test_` if temporarily testing on `*.vercel.app`).

1. **Create Production Instance & Verify Domain**:
   - In the [Clerk Dashboard](https://dashboard.clerk.com/), switch from **Development** to **Create production instance** (or run `bunx clerk@latest auth login` followed by `bunx clerk@latest deploy --mode agent --domain <your-domain>`).
   - Under **Configure → Domains**, set your custom domain (e.g. `awards.yourcompany.com`) and add the Clerk **CNAME / TXT DNS records** at your DNS provider until verified.
2. **Configure Custom Google Cloud OAuth Credentials**:
   - Clerk's shared development Google OAuth keys are disabled in Production.
   - In [Google Cloud Console](https://console.cloud.google.com/) → **APIs & Services → Credentials**, create an **OAuth client ID** (**Web application**):
     - **Authorized JavaScript origins**: `https://<your-domain>`
     - **Authorized redirect URIs**: paste the exact **Authorized Redirect URI** shown in **Clerk Dashboard (Production) → Configure → SSO connections → Google** (with **Use custom credentials** enabled).
   - Paste the Google **Client ID** and **Client Secret** back into Clerk Production's Google SSO settings.
   - Ensure Email/Password and all other login methods remain disabled so users sign in exclusively with Google.
3. **Recreate Organizations & Admin Allowlist in Production**:
   - Development Organizations do not automatically migrate to Production.
   - In the **Production** Clerk instance, enable **Organizations** and **DISABLE "Allow users to create organizations"**.
   - Create your admin committee organization in Production, add your admin accounts, and copy the **new** Production `org_...` ID for `ADMIN_CLERK_ORG_IDS`.
4. **Copy Live API Keys**:
   - Copy `pk_live_...` (`VITE_CLERK_PUBLISHABLE_KEY`) and `sk_live_...` (`CLERK_SECRET_KEY`) from **Production → API Keys**.

### 3. Vercel Deployment

1. **Create / Import Project**:
   - Either import `https://github.com/Adiyasa26/farewell_eal_edc` in the [Vercel Dashboard](https://vercel.com/new) (recommended for Git-based deploys), **or** deploy via CLI:
     ```bash
     vercel login
     vercel --prod
     ```
   - Vercel detects `framework: "tanstack-start"` from [`vercel.json`](./vercel.json) and `bun.lock` (`bun install`).
2. **Set Production Environment Variables** in **Vercel Project Settings → Environment Variables** (scoped to **Production**):
   - `DATABASE_URL` = Neon Production **pooled** (`-pooler`) URL
   - `VITE_CLERK_PUBLISHABLE_KEY` = Clerk Production `pk_live_...`
   - `CLERK_SECRET_KEY` = Clerk Production `sk_live_...`
   - `ADMIN_CLERK_ORG_IDS` = Production Clerk Organization ID(s) / slug(s)
3. **Attach Custom Domain & Redeploy**:
   - Add your custom domain under **Vercel Project Settings → Domains** and configure its DNS record alongside your Clerk DNS records.
   - **Important:** Vite inlines `VITE_CLERK_PUBLISHABLE_KEY` at build time — if you add or update `VITE_CLERK_PUBLISHABLE_KEY` after an initial build, trigger a **Redeploy** (with build cache cleared) so the client bundle receives the live key.

---

## Alchemy.run Deployment (Cloudflare + Optional Neon)

This project includes an [Alchemy.run](https://alchemy.run/) stack in [`alchemy.run.ts`](./alchemy.run.ts) that deploys the TanStack Start Vite app to Cloudflare Workers using `Cloudflare.Website.Vite`, reading `DATABASE_URL`, `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, and `ADMIN_CLERK_ORG_IDS` from `.env` or environment variables.

1. **Configure your Cloudflare profile**:

   ```bash
   bunx alchemy profile edit --add Cloudflare
   ```

2. **Preview the deployment plan**:

   ```bash
   bun run alchemy:plan
   ```

3. **Deploy to Cloudflare**:

   ```bash
   bun run alchemy:deploy
   ```

4. **Local Alchemy dev mode**:

   ```bash
   bun run alchemy:dev
   ```

### Optional: Provisioning Neon via Alchemy (`@alchemy.run/neon`)

[`alchemy.run.ts`](./alchemy.run.ts) includes a commented template showing how to provision a Neon Postgres project and branch directly alongside the Cloudflare deployment using `@alchemy.run/neon`:

- Uncomment the `Neon` and `Layer` imports plus the `Neon.Project` and `Neon.Branch` resource blocks in `alchemy.run.ts`.
- Replace `providers: Cloudflare.providers()` with `providers: Layer.mergeAll(Cloudflare.providers(), Neon.providers())`.
- Add your Neon credentials to your Alchemy profile (`bunx alchemy profile edit --add Neon`) before running `bun run alchemy:plan` and `bun run alchemy:deploy`.

---

## Key Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `/` | Signed-in users | Division onboarding, Typeform nomination wizard, or submitted ballot receipt |
| `/sign-in` | Public | Google-only sign-in entry point |
| `/sso-callback` | Public | Clerk OAuth redirect callback handler |
| `/results` | Signed-in users | Locked countdown screen (while closed) or full award showcase & vote breakdown (once revealed) |
| `/admin` | Clerk Org members only | Event settings, voting/reveal controls, divisions, people, categories, standings, and tie-breaker resolution |
