# Fekrti / فكرتي

A web platform for Tunisia that connects **project owners** (*porteurs de projets*) who need funding with **investors**
looking for reliable projects. French (default), English and Arabic (Tunisian Derja for the interface, Modern Standard
Arabic for legal, RNE and payment content), fully right-to-left in Arabic.

| | |
|---|---|
| Frontend | React 19 + Vite (JavaScript), React Router 6, Tailwind 3, framer-motion, react-i18next, react-hook-form, axios, lucide-react |
| Backend | Node.js + Express + Sequelize (migrations) + MySQL 8, bcrypt, JWT, express-validator, helmet, cors, express-rate-limit, multer |
| Briefs | [`docs/briefs/v2-brief.md`](docs/briefs/v2-brief.md) (the app) + [`docs/briefs/v3-update.md`](docs/briefs/v3-update.md) (trust, verification, payments) |
| Decisions | [`docs/adr-001-stack.md`](docs/adr-001-stack.md), [`adr-002`](docs/adr-002-mysql-and-private-storage.md) (MySQL + private files), [`adr-003`](docs/adr-003-flouci-payments.md) (payments: demo card today, Flouci later) |
| Design system | [`design-system/fekrti/MASTER.md`](design-system/fekrti/MASTER.md) + page overrides in `design-system/fekrti/pages/` |
| API tests | Thunder Client collection in [`server/thunder-tests/`](server/thunder-tests/) — also runnable with `npm --prefix server run test:api` |

## What the platform does (v3)
- **All data in MySQL** (migrations in `server/src/migrations`). The browser keeps only the launch draft (no ID files, no ID numbers) and UI preferences.
- **Verification by the admin.** Owners and investors send their ID (CIN or passport); company investors also send their company and RNE.
  Accounts move *unverified → pending → verified / changes requested / rejected*. The **Verified badge comes only from this check**, never from a plan.
- **Gates.** A project is public only when it is **approved and its owner verified**. Expressing interest, rating, messaging and recording
  investments need a verified account (`NOT_VERIFIED`).
- **Projects** follow *draft → submitted (fee paid) → in review → changes requested ↺ → approved / rejected*, plus *unfunded* after the funding window.
  When changes are requested, the owner can edit **only the flagged fields**.
- **RNE:** 7 digits + a control letter (never I, O or U); the tax ID starts with the RNE; one RNE = one company (unique index, live availability
  check, `RNE_TAKEN`, conflicts logged for the admin). The official check is manual on the RNE site; the admin sets the RNE status.
- **ID files** are stored privately (`server/storage/private`), served only to the admin (`GET /api/admin/files/:id`, audited, `no-store`),
  watermarked in the viewer, and deleted 30 days after the decision.
- **Admin Verification Room** (`/admin/verifications`): queues for owners, investors, projects, ratings and RNE conflicts (oldest first, Pro/Pro+
  first within the same age), document viewer, checklist, decision bar, history from the append-only audit log.
- **Ratings** need a comment (20+ characters) and are moderated; only approved ratings count.
- **Payments: demo card checkout** (no real money). Basic is free; Pro **120 TND** and Pro+ **160 TND** per 30 days, then back to Basic.
  Prices and fee rules live only in `server/src/services/pricing.js` (`GET /api/pricing`). Project fee = **max(25 TND, 0.01 % of the
  amount asked) − plan discount** (10 / 20 / 30 %), paid at submission. Rejected or unfunded after 90 days → **50 % refund** recorded as
  `refund_due` and settled by the admin. Test cards: `4242 4242 4242 4242` and `5555 5555 5555 4444` succeed, `4000 0000 0000 0002` is declined.
- **Investments** are recorded by the investor and confirmed by the owner; funding counts only when both confirm.
- **Insights** (`/admin/insights`): sign-ups, funnel, sectors, governorates, interest sectors, "how did you hear about Fekrti", review time, revenue — CSV per chart.
- **My data** (Settings): JSON export (ID review status only, never files) and account deletion (soft delete, anonymized after 30 days; the admin cannot be deleted).

## Demo accounts (created by the seed)
| Role | Email | Password |
|---|---|---|
| Admin | admin@fekrti.tn | `Admin#Fekrti2026` |
| Owner — Basic (sees ads) | owner.basic@fekrti.tn | `Demo#Fekrti2026` |
| Owner — Pro | owner.pro@fekrti.tn | `Demo#Fekrti2026` |
| Owner — Pro+ | owner.proplus@fekrti.tn | `Demo#Fekrti2026` |
| Investor (portfolio + conversations) | investor.one@fekrti.tn | `Demo#Fekrti2026` |
| Investor | investor.two@fekrti.tn | `Demo#Fekrti2026` |

All demo users and their companies start **verified**. Every dummy owner and investor of the dataset is a real (verified) user with the demo password.
Passwords come from `server/.env` (`SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`). **The seed resets the demo data** (projects, interests,
payments…); it keeps real accounts and the audit log. Never run it on a production database.

## Setup A — everything on localhost
Requirements: Node 20+, MySQL 8.

1. **Database.**
   ```sql
   CREATE DATABASE fekrti CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'fekrti'@'localhost' IDENTIFIED BY 'choose-a-password';
   GRANT ALL ON fekrti.* TO 'fekrti'@'localhost';
   ```
   On this machine MySQL 8.4 runs without a Windows service; start it with:
   ```powershell
   & "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe" --datadir="$env:LOCALAPPDATA\fekrti-mysql\data" --console
   ```
2. **API.**
   ```powershell
   cd server
   copy .env.example .env   # then fill DB_PASSWORD, JWT_SECRET and the SEED_* passwords
   npm install
   npm run migrate          # creates/updates the tables
   npm run seed             # demo accounts + demo data (resets the demo data)
   npm run dev              # http://localhost:5000/api/health
   ```
3. **Web app.**
   ```powershell
   cd client
   copy .env.example .env   # VITE_API_URL=http://localhost:5000/api
   npm install
   npm run dev              # http://localhost:5173
   ```
4. **Checks.**
   - `npm --prefix server run test:api` runs the Thunder Client collection (45 requests) against the local API — run the seed first.
   - `npm --prefix server run selfcheck` checks the fee maths, the demo cards and the unfunded/refund job (re-run the seed afterwards).
   - `npm --prefix client run check:i18n` checks that every translation key exists in fr, en and ar.
   - `npm --prefix server test` runs the unit tests (pricing, RNE rules, demo card) with the Node test runner — no database needed.
   - GitHub Actions runs the same checks on every push and pull request (`.github/workflows/ci.yml`).
   - In VS Code: Thunder Client → *Collections* → *Import* `server/thunder-tests/collections/tc_col_fekrti.json` and the environment
     `server/thunder-tests/environments/tc_env_local.json`.

## Setup A2 — VS Code Live Server (current)
1. Keep the API running (step 2 above).
2. `npm --prefix client run build` after each change (`npm run dev` is still best while coding).
3. In VS Code click **Go Live**. `.vscode/settings.json` serves `client/dist` on http://127.0.0.1:5500 with `index.html` as the fallback.

## Setup B — Railway (API + MySQL), then Netlify
Step by step with every variable, the **storage Volume** (required for ID files and logos) and the smoke tests:
[`docs/DEPLOY_CHECKLIST.md`](docs/DEPLOY_CHECKLIST.md). `npm start` runs the migrations; run `npm run seed` once from the Railway shell.

## API (main routes)
| Area | Routes |
|---|---|
| Auth | `POST /auth/register` (`heardFrom?`), `POST /auth/login`, `GET /auth/me` |
| Me | `PATCH /users/me`, `PATCH /users/me/password`, `GET/POST /me/identity` (multipart ID), `GET /me/verification`, `PATCH /me/investor-profile`, `GET /me/export`, `DELETE /me` |
| Projects | `GET /projects`, `GET /projects/:id`, `POST /projects` (draft), `PATCH /projects/:id` (resubmit), `POST /projects/:id/like · /report · /rating` |
| RNE / files | `GET /companies/rne-available?rne=`, `GET /logos/:key` (public), `GET /admin/files/:id` (admin only) |
| Social | `GET/POST /interests`, `PATCH /interests/:id`, `GET /conversations`, `GET /conversations/:id`, `POST /conversations/:id/messages`, `GET /notifications` |
| Money | `GET /pricing`, `POST /payments`, `POST /payments/:id/pay` (demo card), `GET /payments/:id/verify`, `GET /payments/mine`, `GET/POST /investments`, `PATCH /investments/:id/confirm` |
| Admin | `GET /admin/verifications?tab=`, `/counts`, `/users/:id`, `/projects/:id`, `POST …/decision`, `PATCH /admin/companies/:id/rne`, `PATCH /admin/ratings/:id`, `PATCH /admin/rne-conflicts/:id`, `GET /admin/payments`, `PATCH /admin/payments/:id/refunded`, `GET /admin/insights`, `GET /admin/users…` |

Errors are `{ code, fields? }` (e.g. `EMAIL_TAKEN`, `NOT_VERIFIED`, `RNE_TAKEN`, `ALREADY_PAID`, `INVALID_TRANSITION`) and the client translates them in all 3 languages.

## Project structure
```
client/  src/pages/{public,auth,owner,investor,shared,admin,payments} · components/ · layouts/ · services/ · context/ · hooks/
         src/i18n/locales/{fr,en,ar}/<area>.json   ·   scripts/check-i18n.mjs
server/  src/{config,migrations,models,controllers,routes,middlewares,services,seeders} · jobs.js · selfcheck.js · thunder-tests/
         storage/{private,public}   (uploads, gitignored — a Volume on Railway)
```

## Known shortcuts & upgrade paths
Collected from the `ponytail:` / `shortcut:` comments in the code (search for them to find each spot).

| Where | Shortcut | Upgrade path |
|---|---|---|
| `server/src/services/cardService.js`, `client/src/pages/payments/CardCheckout.jsx` | Demo card checkout: test cards only, no real money. | Put a real gateway (Flouci as designed in ADR-003, Konnect, Stripe…) behind `charge()` and redirect to its hosted checkout. |
| `server/src/services/refunds.js` | 50 % refunds are `refund_due` rows the admin settles by hand. | Call the gateway's refund API once one supports partial refunds. |
| `server/src/services/storage.js` | Local disk driver only (a Railway Volume). | Add an s3/cloudinary driver with the same `put/read/remove`. |
| `server/src/services/files.js` | EXIF is stripped from JPEG/PNG only; WebP/PDF metadata is kept. | Re-encode images (e.g. `sharp`) and flatten PDFs. |
| `server/src/services/rneService.js` | No public RNE API: the official check is manual. | Implement `lookup()` (the `TODO RNE` comment) when an API exists. |
| `server/src/jobs.js` | Daily jobs (ID purge, unfunded + refund, plan expiry, anonymization) run with `setInterval` in the API process. | Railway Cron or a worker when the API runs on several instances. |
| `server/src/controllers/insightsController.js` | Insights aggregate whole tables in memory. | SQL `GROUP BY` or a reporting table past ~100k rows. |
| `client/src/services/projectService.js` | The client filters and ranks the project list. | Move filters and ranking to SQL beyond a few hundred projects. |
| `server/src/controllers/adminController.js` | Admin user list has no pagination. | `limit/offset` when the list grows. |
| `client/src/services/interestService.js`, `socialController.js` | No real-time chat: a message shows on the next read. | WebSocket or polling. |
| `server/src/seeders/seed.js` | Seeded projects predate the v3 fee: no funding window, no refund. | Real projects get both automatically. |
| Plans | One payment = 30 days, no auto-renewal (expired plans go back to Basic). | Recurring payments with the real gateway. |
| `client/src/pages/auth/ForgotPassword.jsx` | No reset email (no mail service). | `POST /auth/forgot-password` + token link. |
| `client/src/components/Contact.jsx`, `services/adService.js`, `pages/owner/OwnerHome.jsx` | Contact handles and ads are constants; ads have no link yet. | Admin-managed settings/ads tables. |
| `client/src/pages/shared/Settings.jsx` | Password change calls the API directly from the page. | Move it into `userService`. |

## Not in this update
The legal/crowdfunding wording (v3 brief, blind spot #5) is unchanged on purpose.
