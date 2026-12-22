# CommunityOS — Club & Community Management SaaS

Multi-organization SaaS for clubs, associations and communities, built with **Next.js 16 (App Router) + MySQL/MariaDB (Prisma 7)** and **local file storage**.

Three areas:

| Area | URL | Who |
| --- | --- | --- |
| SaaS Super Admin | `/admin` | Platform owner: organizations, subscriptions, payments history, reports |
| Organization Admin | `/o/{slug}/admin` | Org admins (roles: Org Admin, Treasurer, Secretary, Viewer) |
| Member App (PWA) | `/o/{slug}/app` | Members, mobile-first, installable |

## Features

- **Super Admin** — organizations (logo, slug, monthly amount, activation window, first admin account), activate/deactivate, monthly subscription payments (Paid / Pending / Overdue), payment history, revenue reports, reset org-admin passwords.
- **Org Admin** — dashboard (KPIs, membership donut, activities, quick actions); members (full profile, photo, categories, CSV export, app password reset; only ID, name and mobile are required); membership fees (fee plans, assign, record/undo payments) and contributions; notices (rich text, attachments, drafts, audience = all / category / committee, validity window); finance (summary with monthly chart, ledger with running balance, income & expense with attachments, FY filters, CSV); committees (tenure, members & designations); meetings (agendas, response modes, invitees, response tracking, minutes with resolution visibility, attendance, attachments, print); events (banner, registration window, admin registration, cash/GPay payments, verify member-submitted UPI references, CSV); reports; settings (profile, UPI ID, FY start, ledger visibility, admin users & roles, categories, opening balances).
- **Member App** — mobile + password login (forced change on first login), home with member card + QR, club banner, quick tiles; events (register, pay via GPay/UPI deep link + QR, submit reference → admin verifies); notices with priority filter and downloads; meetings (accept / reject / tentative with reason, resolutions shared with you); committees; directory (medical/emergency details hidden from others); my payments; membership; financial ledger (if enabled); profile (members edit their own details and photo).
- **Finance integration** — every confirmed fee, contribution or event payment auto-posts an income entry (Bank, or Cash for cash payments); undoing removes it.
- **Subscription gate** — when an organization is deactivated or its activation period has ended, its admins and members cannot sign in.
- **Security** — bcrypt-hashed passwords/PINs, signed httpOnly session cookies per realm, captcha + rate limiting on web logins, all queries scoped to the signed-in organization, role checks in every server action, uploads type/size-checked and served only through an authorization-checked route, CSV formula-injection escaping, sanitized notice HTML.

## Requirements

- Node.js 20+ (developed on Node 26) and npm
- MySQL 8 or MariaDB 10.4+ (e.g. XAMPP)

## Setup

```bash
npm install
cp .env.example .env          # then set AUTH_SECRET to a long random value
```

Create the database (XAMPP: `C:\xampp\mysql\bin\mysql -uroot -e "CREATE DATABASE club_community CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"`), then:

```bash
npx prisma migrate deploy     # create tables
npx prisma generate           # generate the Prisma client
npm run db:seed               # optional: demo data (wipes existing data)
npm run dev                   # http://localhost:3000
```

Production: `npm run build && npm start`. Uploaded files go to `storage/uploads/` (configurable with `UPLOAD_DIR`); back this folder up together with the database.

## Demo data & test logins (seed only — change before real use)

| Login | URL | Username | Password |
| --- | --- | --- | --- |
| Super Admin | `/admin/login` | `superadmin` | `Super@123` |
| Org Admin (all access) | `/o/demo/admin/login` | `admin` | `Admin@123` |
| Treasurer / Secretary / Viewer | `/o/demo/admin/login` | `treasurer` / `secretary` / `viewer` | `Admin@123` |
| Member | `/o/demo/app/login` | any member's mobile number (see Members list) | PIN `1234` |

Seeded organizations: `demo` (rich data), `riverside` (expiring soon, one month overdue), `alumni` (expired → logins blocked), `arts` (deactivated → logins blocked), and `gulmohar97` — Gulmohar Memories of 97, a real SSLC-batch reunion club (see `prisma/seed-gulmohar.ts`; member app login `9000097003` / PIN `1234`).

## Deploying to Vercel

The `vercel-build` script (`scripts/vercel-build.mjs`) picks the mode from the project's environment variables:

- **With `DATABASE_URL`** (hosted MySQL, e.g. TiDB Cloud; add `?sslaccept=strict`): runs `prisma migrate deploy`, then builds. Also set `AUTH_SECRET`.
- **Without `DATABASE_URL` — demo mode:** `scripts/demo-db.mjs` derives a SQLite schema from `prisma/schema.prisma`, seeds `prisma/demo/demo.db`, and bundles it into the deployment. Each server instance works on its own copy in `/tmp`, so **changes are temporary** and reset when the instance is recycled. A banner on every page says so. Sessions are signed with a random per-build secret unless `AUTH_SECRET` is set.

Uploads go to Vercel Blob (private) when a Blob store is connected (`BLOB_READ_WRITE_TOKEN`), otherwise to `UPLOAD_DIR`. Vercel limits request bodies to about 4.5 MB.

## Deploying to Hostinger (Node.js web app)

Upload a zip of the repository (`git archive --format=zip -o app.zip HEAD`) as a Node.js web app. Hostinger detects Next.js, runs `npm install` and `npm run build`, and adds a MySQL database with its `DATABASE_URL`. Environment variables:

| Variable | Value |
|---|---|
| `DATABASE_URL` | set by Hostinger when the database is connected |
| `AUTH_SECRET` | long random string |
| `UPLOAD_DIR` | an absolute folder outside the app, e.g. `/home/<user>/club-storage/uploads` (redeploys replace the app folder); push keys are kept beside it |
| `DB_SETUP_ON_BUILD` | `1`: `npm run build` first applies migrations and creates the first super admin (`scripts/prebuild.mjs`) |
| `SUPERADMIN_USERNAME`, `SUPERADMIN_PASSWORD` | the first super admin, created only while none exists; remove the password after the first login |

Never run the seed (`npm run db:seed`) against a live database: it empties every table.

Table names are lowercase on every server (`@@map` in `prisma/schema.prisma`), so a database exported from a local XAMPP install imports into Linux MySQL unchanged. Uploaded files are not in the database: copy `storage/uploads` to `UPLOAD_DIR` too.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) for subscription status, FY ranges, ledger balances, event phases, permissions |
| `npm run db:migrate` | Apply migrations |
| `npm run db:seed` | Load demo data |
| `npm run db:reset` | Drop, re-migrate and re-seed |

## Project layout

```
prisma/schema.prisma, prisma/seed.ts
src/proxy.ts                         # realm cookie gate (Next 16 "proxy", formerly middleware)
src/lib/                             # db, auth (jwt/session/captcha/ratelimit), domain rules, storage, formatting
src/server/                          # server actions per module (all org-scoped + role-checked)
src/components/                      # admin shell, mobile shell, UI kit, charts, forms
src/app/admin/...                    # Super Admin
src/app/o/[slug]/admin/...           # Organization Admin
src/app/o/[slug]/app/...             # Member PWA (+ /o/[slug]/manifest.webmanifest)
src/app/api/{files,captcha,export}   # file download, captcha image, CSV exports
public/sw.js                         # service worker (static assets only; pages are never cached)
tests/domain.test.ts
```

## Notes

- Forgot password: there is no email service. Super Admin resets org-admin passwords; org admins reset member PINs.
- GPay/UPI: no payment gateway. Members pay through their UPI app using the org's UPI ID, then submit the transaction reference; a Treasurer/Org Admin verifies it, which marks the registration Paid and posts the income.
- The service worker registers only in production builds (`npm run build && npm start`).
- Automated UI testing: setting `CAPTCHA_BYPASS=1` (e.g. in `.env.local`) skips the login captcha, but only when `NODE_ENV` is not `production`. Leave it unset normally.
