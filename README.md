# ScholaOS — Offline-First Digital School Platform

A Cloudflare-first school platform with a self-service public website builder, school
management, online admissions, parent/student portals, and cryptographically signed
offline computer-based testing (CBT).

The project is a TypeScript monorepo:

```
apps/
  web/      React 19 + Vite PWA (public site, dashboard, CBT runner)
  worker/   Hono API on Cloudflare Workers + D1, R2, KV, Queues
packages/
  shared/   Shared types, RBAC matrix, Web Crypto helpers
```

## What works end to end

- **School registration** — creates an isolated institution, admin user, starter
  subscription, website draft, and an open admission cycle.
- **Public website builder** — edit hero copy, SEO, colours, logo, and sections; publish
  or unpublish. Published sites render at `#/school/:slug`.
- **School Discovery Directory** — only schools that publish and explicitly opt in appear.
  Public pages never expose student, staff, exam, or financial records.
- **Online admissions** — public application form on each school site, tracking codes,
  review/accept/reject workflow, and one-click enrolment into the student database.
- **Students, classes & attendance** — add students and classes, take daily attendance with
  upsert semantics, create invoices, and record payments with receipts.
- **Portals** — students and parents see only their own/linked children’s report cards,
  attendance, invoices, and announcements. Admins can create student logins and link one
  parent account to multiple siblings.
- **Offline CBT** — staff author exams; the server signs the delivery package with ECDSA
  P-256. Students download published packages, verify them in the browser, answer offline,
  and queue idempotent submissions that sync when connectivity returns.
- **Answer-key isolation** — delivered CBT packages contain prompts, options, and points
  but never `correctIndex`. The answer key is stored separately for server-side grading.
- **Audit logging** — administrative actions are recorded in `audit_logs`.
- **RBAC** — seven roles with explicit permission checks on every tenant-scoped route.

## Design

The UI uses the **EduNext** visual system in `apps/web/src/styles/edunext.css`:
navy (`#0D1B2A`), gold (`#F5A623`), Plus Jakarta Sans display type, Inter body type, and a
responsive marketing site, dashboard, and tenant-rendered public school website.

The older Sandhill stylesheet remains for legacy utility class names during migration.

## Prerequisites

- Node.js 20+
- npm 10+
- A Cloudflare account for deployment (not required for local development)

## Local development

```bash
npm install
npm run db:migrate:local     # apply D1 migrations to the local database
npm run dev:worker           # http://127.0.0.1:8787
npm run dev:web              # http://127.0.0.1:5173
```

The Vite dev server proxies `/api` to `127.0.0.1:8787`.

### Try the product

1. Open the web app and click **Start Free Trial**.
2. Register a school. You land in the dashboard.
3. Open **Setup** and apply the onboarding plan, or add classes/students manually.
4. Open **Website**, edit the hero/sections, and publish. Opt in to the directory.
5. Open **Admissions** to see the open cycle and the public application form.
6. Open **CBT Exams**, create an exam, then open the public **Offline CBT** page to
   download and run it offline.
7. In **Students**, create a student or parent login, then sign in with that account to see
   the portal.

## Migrations

Migrations live in `apps/worker/src/db/migrations`:

- `0001_initial_schema.sql` — tenants, users, academics, fees, admissions, CBT, audit.
- `0002_admission_cycle_created_at.sql` — cycle creation timestamps.
- `0003_cbt_answer_key.sql` — separates the CBT answer key from student packages.

```bash
npm run db:migrate:local
npm run db:migrate:remote
```

Always run migrations before deploying worker code that references new columns.

## Environment

`apps/worker/wrangler.toml` defines placeholder bindings. Replace them with real
Cloudflare resource IDs before deploying:

```toml
[[d1_databases]]
binding = "DB"
database_name = "school_platform_db"
database_id = "<real-d1-id>"

[[r2_buckets]]
binding = "ASSETS_BUCKET"
bucket_name = "<real-bucket>"

[[kv_namespaces]]
binding = "PUBLIC_CACHE"
id = "<real-kv-id>"
```

Set `JWT_SECRET` as a Worker secret. The development fallback secret in
`apps/worker/src/middleware/auth.ts` must never be used in production:

```bash
cd apps/worker
npx wrangler secret put JWT_SECRET
```

Optional: `APP_DOMAIN` for public sitemap URLs.

## API overview

Public:

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/public/directory` | Published, opted-in schools |
| GET | `/api/public/schools/:slug` | Published school website |
| GET | `/api/public/schools/:slug/sitemap.xml` | Sitemap |
| GET | `/api/admissions/cycles/:slug` | Open public application cycle |
| POST | `/api/admissions/apply/:cycleId` | Submit application |
| GET | `/api/admissions/track/:code` | Track application |

Authenticated (Bearer session token):

- `/api/auth/*` — register, login, current session
- `/api/website/*` — draft config, publish, unpublish
- `/api/onboarding/*` — deterministic plan, human approval
- `/api/school/*` — classes, students, attendance, invoices, payments, announcements,
  student/parent account provisioning
- `/api/portal/*` — strict parent-linked and student-self reads
- `/api/admissions/manage/*` — cycles, applications, decisions, enrolment
- `/api/cbt/*` — exams, signed packages, idempotent submission sync
- `/api/billing/*` — plan changes and institution-owned data export
- `/api/support/*` — time-limited, audited support sessions

## Security model

- Every school-scoped query binds `institution_id` from the verified session.
- Parent reads require an explicit `parent_student_links` row.
- Student reads require `students.user_id = session.sub`.
- CBT package verification uses Web Crypto ECDSA P-256 in the browser.
- CBT submissions are idempotent on `(institution_id, idempotency_key)`.
- Onboarding never applies changes without an administrator approval step.
- Public website and directory payloads are explicit allowlists, not row dumps.

## Tests

```bash
npm test
npm run typecheck
npm run build
```

Tests cover Web Crypto signing/verification, password hashing, session tokens, the RBAC
matrix, and hash routing.

## Known limitations / next steps

- Billing upgrades are plan-state changes only; no payment provider is connected.
- Email delivery is not wired up; portal credentials are created with a temporary password
  that an administrator shares out of band.
- Report-card creation/grading endpoints exist at the schema level but have no authoring
  UI yet; portals display published report cards when present.
- Support-session management has API endpoints but no dedicated screen.
- The service worker caches the app shell; it does not yet precache every build asset
  revision.
