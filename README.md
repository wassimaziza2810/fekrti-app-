# Fekrti / فكرتي

A web platform for Tunisia that connects **project owners** (*porteurs de projets*) who need funding with **investors**
looking for reliable projects. French (default), English and Arabic (Tunisian Derja for the interface, Modern Standard
Arabic for legal, RNE and payment content), fully right-to-left in Arabic.

| | |
|---|---|
| Frontend | React 19 + Vite (JavaScript), React Router 6, Tailwind 3, Motion (motion/react), react-i18next, react-hook-form, axios, lucide-react |
| Backend | Node.js + Express + Sequelize (migrations) + MySQL 8, bcrypt, JWT, express-validator, helmet, cors, express-rate-limit, multer |
| Deploy | Railway (API + MySQL + Volume) and Netlify (web app): [`docs/DEPLOY_CHECKLIST.md`](docs/DEPLOY_CHECKLIST.md) |
| Design system | [`design-system/fekrti/MASTER.md`](design-system/fekrti/MASTER.md) + page overrides in `design-system/fekrti/pages/` |
| API tests | Thunder Client collection in [`server/thunder-tests/`](server/thunder-tests/) — also runnable with `npm --prefix server run test:api` |

## What the platform does (v3)
- **All data in MySQL** (migrations in `server/src/migrations`). The browser keeps only the launch draft (no ID files, no ID numbers) and UI preferences.
- **Verification by the admin.** Owners and investors send their ID (CIN or passport); company investors also send their company and RNE.
  Accounts move *unverified → pending → verified / changes requested / rejected*. The **Verified badge comes only from this check**, never from a plan.
- **Gates.** A project is public only when it is **approved and its owner verified**. Expressing interest, rating, messaging and recording
  investments need a verified account (`NOT_VERIFIED`).
- **Projects** follow *draft → submitted → in review → changes requested ↺ → approved (fixed fee paid) → published / rejected*, plus *unfunded* after the funding window.
  When changes are requested, the owner can edit **only the flagged fields**.
- **Proof that the project exists.** The owner adds 1 to 3 pieces (invoice, quote or photo) in the launch pad step 4 or on the project page;
  files go to private storage (`server/src/services/proofs.js`, table `project_proofs`) and only the admin opens them (`GET /api/admin/proofs/:id`,
  audited). Submission and approval both need at least one proof (`PROOF_REQUIRED`), and the verification room lists them in the checklist.
- **Project identity recheck.** Each project keeps its own link to the owner's ID (`project_identities`); the admin confirms the name on the ID
  against the owner and the RNE manager before approving, and only an ID on file allows approval (`IDENTITY_REQUIRED`).
- **RNE:** 7 digits + a control letter (never I, O or U); the tax ID starts with the RNE; one RNE = one company (unique index, live availability
  check, `RNE_TAKEN`, conflicts logged for the admin). The official check is manual on the RNE site; the admin sets the RNE status.
- **ID files** are stored privately (`server/storage/private`), served only to the admin (`GET /api/admin/files/:id`, audited, `no-store`),
  watermarked in the viewer, and deleted 30 days after the decision.
- **Password reset without email.** The admin generates a one-time link on the user's page (`POST /api/admin/users/:id/password-reset-link`).
  Only the SHA-256 hash of the token is stored (`password_reset_tokens`); the link works once, for 1 hour, and a newer link cancels the older ones.
  The user opens `/reset-password?token=…` to choose a new password (`RESET_INVALID`, `RESET_EXPIRED`). No email is sent: the admin sends the link by hand.
- **Two admin roles** (Phase 3, server-side permissions in `server/src/services/adminRoles.js`, `requireAdmin` on every admin route):
  **principal** runs the platform (money, payments, releases, payouts, refunds, revenue declarations, Circle approvals, settings, insights, user accounts)
  and can also verify; **verifier** only does the verification work (verification room, project decisions, proofs, ID files, ratings, reports, user list).
  The verifier does not see the money and settings links. Demo: `admin@fekrti.tn` (principal) and `verifier@fekrti.tn` (verifier).
- **The Circle** (Phase 3, `server/src/services/cercleRules.js`, table `cercle_memberships`): big investors ask to join from Settings
  (verified account, **50 000 TND** of confirmed investments in total); the principal admin accepts **10 new members per quarter** (`CERCLE_FULL`);
  the member then pays **650 TND per year** by demo card (`purpose: 'cercle'`). On large projects (**50 000 TND and more**): Circle members
  get **48 h early access**, a **5 000 TND** minimum ticket and Circle limits (25 000 TND per ticket, 150 000 TND total); other investors
  keep a **1 000 TND** minimum ticket and **20 % of the project** stays reserved for them (`CERCLE_EARLY`, `INVEST_CERCLE_MIN`, `CERCLE_RESERVE`).
- **Cards.** The investor sees their own saved card (brand + last 4). The admin money screen shows only the **first 2 digits** and the status
  (`GET /admin/money` no longer returns `last4`).
- **Admin Verification Room** (`/admin/verifications`): queues for owners, investors, projects, ratings and RNE conflicts (oldest first, Pro/Pro+
  first within the same age), document viewer, checklist, decision bar, history from the append-only audit log.
- **Ratings** need a comment (20+ characters) and are moderated; only approved ratings count.
- **Payments: demo card checkout** (no real money). Owner plans: Basic free, Pro **40 TND** and Pro+ **90 TND** per 30 days, then back to
  Basic, with a commission on funds raised of **3 % / 2 % / 1 %**. Investor plans: free, **40 TND** and **60 TND** per 30 days; the plan
  sets the investment ceiling and the minimum investment is **100 TND**.
  Prices and fee rules live only in `server/src/services/pricing.js` (`GET /api/pricing`). The launch fee is fixed by funding goal:
  **50 TND up to 10 000 TND, 80 TND up to 50 000 TND, 120 TND beyond** — the same for every plan, paid only once the admin approves the
  project. A paid plan never changes the ranking. When the collection ends under 30 % of the objective → **50 % refund** of the fixed fee,
  recorded as `refund_due` and settled by the admin. Test cards: `4242 4242 4242 4242` and `5555 5555 5555 4444` succeed, `4000 0000 0000 0002` is declined.
- **Investments** are recorded by the investor and confirmed by the owner; funding counts only when both confirm. Before investing, the
  Fund dialog shows a **risk warning** ("you can lose your money") and the investor must tick the box; the server requires
  `riskAccepted: true` (`RISK_NOT_ACCEPTED`).
- **Staged release approved by the admin.** No automatic release: `/admin/money` shows one row per project and stage. Stage 1 is ready once the
  objective is reached and the last reservation is 72 h old; the admin approves it, the reserved tickets go to `released_1` and the commission is
  charged once (`commissionChargedAt`, `commissionMillimes`). Stage 2 is ready 30 days after stage 1 and moves them to `released_2`. The owner
  gets a `fundsReleased` notification. Rules live in `server/src/services/investmentWindows.js` and `investmentPayments.js`.
  (`releaseFunds` was removed from `server/src/jobs.js`.)
- **Settlements.** A declared month of revenue with its supporting document (image or PDF, required — `DOCUMENT_REQUIRED`) creates one payout
  per investor. A change of 50 % or more against the previous declared month flags the declaration automatically (`large_change`,
  `server/src/services/revenueChecks.js`); the admin checks all declarations in `/admin/money` (flagged first), opens the private document,
  and flags or clears each with a note (`/admin/revenue-declarations`). The admin pays each payout by bank transfer and marks it paid with
  the transfer reference and an optional proof (private, admin only, audited). The investor reads the payout in the portfolio and opens a
  printable receipt. The 50 % refunds work the same way.
- **Refund demands.** Owners and investors open a floating form on any page: the amount already paid is read from the payments table and
  shown read-only, with the user's name, email and account type, plus the reason. The admin approves or refuses in `/admin/money` and the user
  is notified. The amount is never sent by the client.
- **Admin refunds** (`/admin/refunds`): every demand from owners and investors, the approve/refuse decision, the real payment with its
  transfer reference and proof, and a money balance per user (paid − refunded). A paid refund creates a payment row, so it shows in the
  admin payments list, in the user's history and on a printable receipt.
- **Profile** (`/profile`): both users see their information and every receipt (payments, refunds, and revenue shares for investors) in one place.
- **Insights** (`/admin/insights`): sign-ups, funnel, sectors, governorates, interest sectors, "how did you hear about Fekrti", review time, revenue — CSV per chart.
- **My data** (Settings): JSON export (ID review status only, never files) and account deletion (soft delete, anonymized after 30 days; the admin cannot be deleted).

## Demo accounts (created by the seed)
| Role | Email | Password |
|---|---|---|
| Admin — principal | admin@fekrti.tn | `Admin#Fekrti2026` |
| Admin — verifier (verification only) | verifier@fekrti.tn | `Admin#Fekrti2026` |
| Owner — Basic (sees ads) | owner.basic@fekrti.tn | `Demo#Fekrti2026` |
| Owner — Pro | owner.pro@fekrti.tn | `Demo#Fekrti2026` |
| Owner — Pro+ | owner.proplus@fekrti.tn | `Demo#Fekrti2026` |
| Investor (portfolio + conversations) | investor.one@fekrti.tn | `Demo#Fekrti2026` |
| Investor | investor.two@fekrti.tn | `Demo#Fekrti2026` |

All demo users and their companies start **verified**. Every dummy owner and investor of the dataset is a real (verified) user with the demo password.
Passwords come from `server/.env` (`SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD`). **The seed resets the demo data** (projects, interests,
payments…); it keeps real accounts and the audit log. Never run it on a database that holds data you want to keep. When `NODE_ENV=production`
the seed refuses to run unless `SEED_ALLOW_PRODUCTION=yes` is set, and that flag is only for a throwaway demo database.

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
[`docs/DEPLOY_CHECKLIST.md`](docs/DEPLOY_CHECKLIST.md). `npm start` runs the migrations. Run `npm run seed` only on a new demo database
(never on a database with data to keep): it resets the demo data and refuses when `NODE_ENV=production` without `SEED_ALLOW_PRODUCTION=yes`.

## API (main routes)
| Area | Routes |
|---|---|
| Auth | `POST /auth/register` (`heardFrom?`), `POST /auth/login`, `GET /auth/me`, `GET/POST /auth/password-reset/:token` (one-time link, 1 hour) |
| Me | `PATCH /users/me`, `PATCH /users/me/password`, `GET/POST /me/identity` (multipart ID), `GET /me/verification`, `PATCH /me/investor-profile`, `GET /me/export`, `DELETE /me` |
| Projects | `GET /projects`, `GET /projects/:id`, `POST /projects` (draft), `PATCH /projects/:id` (resubmit), `POST /projects/:id/submit`, `POST /projects/:id/proofs` (multipart `proof`, `kind`), `DELETE /projects/:id/proofs/:proofId`, `POST /projects/:id/like · /report · /rating` |
| RNE / files | `GET /companies/rne-available?rne=`, `GET /logos/:key` (public), `GET /admin/files/:id`, `GET /admin/proofs/:id` (admin only) |
| Social | `GET/POST /interests`, `PATCH /interests/:id`, `GET /conversations`, `GET /conversations/:id`, `POST /conversations/:id/messages`, `GET /notifications` |
| Cercle | `GET /me/cercle`, `POST /me/cercle/request` (investor), `GET /admin/cercle`, `PATCH /admin/cercle/:id` (`approved` / `rejected`, principal), `POST /payments` with `purpose: 'cercle'` (650 TND/year, demo card) |
| Money | `GET /pricing`, `POST /payments`, `POST /payments/:id/pay` (demo card), `GET /payments/:id/verify`, `GET /payments/mine`, `GET /payments/:id/receipt`, `GET/POST /investments` (`riskAccepted: true`), `PATCH /investments/:id/confirm`, `POST /projects/:id/revenue` (multipart `month`, `revenue`, `document`), `GET /projects/:id/share`, `GET /investors/me/payouts` |
| Refunds | `GET /refund-requests/summary`, `POST /refund-requests` (reason only), `GET /refund-requests/mine`, `GET /admin/refund-requests?status=` (with per-user balances), `PATCH /admin/refund-requests/:id` (approve/refuse), `PATCH /admin/refund-requests/:id/paid` (multipart `proof`, creates the refund payment) |
| Settlements | `GET /admin/payouts?status=`, `PATCH /admin/payouts/:id/paid` (multipart `proof`), `GET /admin/payouts/:id/proof`, `GET /admin/payments/:id/proof`, `GET /payouts/:id/receipt`, `GET /admin/money` (includes `releaseQueue`), `POST /admin/money/releases/:projectId` (`{ stage: 'first' \| 'second' }`), `GET /admin/revenue-declarations`, `PATCH /admin/revenue-declarations/:id` (`flagged` / `cleared`, `note?`), `GET /admin/revenue-declarations/:id/document` |
| Admin | `GET /admin/verifications?tab=`, `/counts`, `/users/:id`, `/projects/:id`, `POST …/decision`, `PATCH /admin/companies/:id/rne`, `PATCH /admin/ratings/:id`, `PATCH /admin/rne-conflicts/:id`, `GET /admin/payments`, `PATCH /admin/payments/:id/refunded`, `GET /admin/insights`, `GET /admin/users…`, `POST /admin/users/:id/password-reset-link` |

Errors are `{ code, fields? }` (e.g. `EMAIL_TAKEN`, `NOT_VERIFIED`, `RNE_TAKEN`, `ALREADY_PAID`, `INVALID_TRANSITION`, `PROOF_REQUIRED`,
`PROOF_LIMIT`, `DOCUMENT_REQUIRED`, `RISK_NOT_ACCEPTED`, `RELEASE_NOT_READY`, `RELEASE_NOT_FUNDED`, `RESET_INVALID`, `RESET_EXPIRED`,
`INVEST_CERCLE_MIN`, `CERCLE_EARLY`, `CERCLE_RESERVE`, `CERCLE_REQUIREMENTS`, `CERCLE_ALREADY`, `CERCLE_ACTIVE`, `CERCLE_REQUIRED`, `CERCLE_FULL`) and the client translates them in all 3 languages.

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
| `server/src/services/refunds.js`, `server/src/controllers/settlementController.js` | 50 % refunds and revenue-share payouts are marked paid by the admin after a real bank transfer: the reference, the date and an optional proof are kept, and the investor gets a receipt. The money itself moves outside the app. | Call the gateway's refund/payout API once one supports partial payouts. |
| `server/src/controllers/refundRequestController.js` | A refund demand records the amount already paid and the reason; the admin approves or refuses by hand. No money moves in the app. | Reuse the settlement flow (`settlementController`) to attach the transfer reference and a proof once the demand is approved. |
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
| `client/src/pages/auth/ForgotPassword.jsx`, `server/src/services/passwordReset.js` | No mail service: the admin generates a one-time reset link (1 hour) and gives it to the user by hand. | Add a mail service and a public `POST /auth/forgot-password` that emails the same link. |
| `client/src/components/Contact.jsx`, `services/adService.js`, `pages/owner/OwnerHome.jsx` | Contact handles and ads are constants; ads have no link yet. | Admin-managed settings/ads tables. |
| `client/src/pages/shared/Settings.jsx` | Password change calls the API directly from the page. | Move it into `userService`. |

## Not in this update
The legal/crowdfunding wording (v3 brief, blind spot #5) is unchanged on purpose.
