# Fekrti — deploy checklist (Railway API + MySQL, Netlify web app)

Short, ordered steps. Check each box on the real deployment. Every value below is read by the code in this repo
(`server/src/server.js`, `server/src/config/db.js`, `server/src/services/storage.js`, `netlify.toml`…).

> **Never run `npm run seed` on a database that holds data you want to keep.** The seed truncates and rebuilds the demo
> data (projects, investments, payments, declarations, proofs). It keeps user accounts and the audit log, but it deletes
> everything else. When `NODE_ENV=production` the seed refuses to run unless `SEED_ALLOW_PRODUCTION=yes` is set, and that
> flag is only for a brand-new throwaway demo database.

## 1. Database (Railway MySQL)

- [ ] Create the API service first, then add **MySQL** from the Railway canvas (it sets `MYSQLHOST`, `MYSQLPORT`,
      `MYSQLDATABASE`, `MYSQLUSER`, `MYSQLPASSWORD`, `MYSQL_URL` on the MySQL service).
- [ ] On the **API service**, map them to the names the code reads (or set one `DATABASE_URL`):
      `DATABASE_URL=${{MySQL.MYSQL_URL}}` (simplest), **or** `DB_DIALECT=mysql`, `DB_HOST=${{MySQL.MYSQLHOST}}`,
      `DB_PORT=${{MySQL.MYSQLPORT}}`, `DB_NAME=${{MySQL.MYSQLDATABASE}}`, `DB_USER=${{MySQL.MYSQLUSER}}`,
      `DB_PASSWORD=${{MySQL.MYSQLPASSWORD}}`.
- [ ] Do **not** create tables by hand and never call `sequelize.sync()`: the schema comes from `server/src/migrations`.

## 2. API service (Railway, root directory `server`)

- [ ] Service **Root Directory** = `server` (the folder with `package.json`).
- [ ] Build: `npm ci` (or `npm install`). Start command: `npm start` — this runs `npm run migrate` then `node src/server.js`.
      The migration log must appear at each deploy (`No migrations were executed` / `migrated` lines).
- [ ] Node 20 or newer (CI uses Node 20).

### Environment variables (Settings → Variables)

| Variable | Value on Railway | Notes |
|---|---|---|
| `PORT` | Railway sets it; do not set it yourself | `server.js` reads `process.env.PORT` |
| `NODE_ENV` | `production` | also blocks the seed by default |
| `CLIENT_ORIGIN` | `https://<your-site>.netlify.app` (add the custom domain, comma-separated, no trailing slash) | CORS allow-list → see §4 |
| `TRUST_PROXY` | `1` | Railway puts the client IP in `X-Forwarded-For`; without this, rate limits see the proxy IP |
| `DATABASE_URL` or `DB_*` | see §1 | |
| `JWT_SECRET` | long random string (48+ chars, e.g. `openssl rand -hex 32`) | the API refuses to boot without it; changing it logs everyone out |
| `JWT_EXPIRES_IN` | `7d` (optional) | session length |
| `API_PUBLIC_URL` | `https://<your-api>.up.railway.app/api` | used in public logo links |
| `STORAGE_DIR` | `/app/storage` | must match the mounted Volume → see §3 |
| `ID_RETENTION_DAYS` | `30` | ID files deleted this many days after the admin decision |
| `FUNDING_WINDOW_DAYS` | `90` | optional, overrides the funding window default |
| `SEED_ADMIN_PASSWORD`, `SEED_DEMO_PASSWORD` | only if you run the seed on a new demo database | demo accounts are seeded with these passwords |

- [ ] Never commit `server/.env` or `client/.env` (both are gitignored). Keep secrets only in Railway / Netlify variables.

## 3. Storage Volume (required)

Without a Volume, every ID file, project proof, revenue document, logo and settlement proof is lost on each redeploy.

- [ ] On the API service: **+ Volume** → mount path `/app/storage`.
- [ ] Set `STORAGE_DIR=/app/storage` (same path, no trailing slash).
- [ ] Redeploy, then check: upload a project logo (or an ID file) → restart/redeploy → the file still opens.
- [ ] Volume contents must survive: `private/` (ID files, proofs, revenue documents, settlement proofs — served only through
      audited admin routes) and `public/` (logos — served by `GET /api/logos/:key`).

## 4. CORS and environment checks

- [ ] `CLIENT_ORIGIN` contains **exactly** the origin the browser uses: scheme + host, no path, no trailing slash
      (e.g. `https://fekrti.netlify.app`). Add `https://deploy-preview-*--<site>.netlify.app` if you use previews.
      Extra spaces are trimmed and trailing slashes removed by the server, but do not rely on it.
- [ ] From a terminal, a preflight from the Netlify origin must return the header:
      ```bash
      curl -i -X OPTIONS https://<your-api>.up.railway.app/api/auth/login \
        -H "Origin: https://<your-site>.netlify.app" \
        -H "Access-Control-Request-Method: POST" \
        -H "Access-Control-Request-Headers: content-type"
      # expect: 204 and access-control-allow-origin: https://<your-site>.netlify.app
      ```
- [ ] An origin that is **not** in `CLIENT_ORIGIN` gets no `access-control-allow-origin` header (the browser blocks it).
- [ ] `curl https://<your-api>.up.railway.app/api/health` → `{"status":"ok",...}`.
- [ ] `TRUST_PROXY=1` is set, so the login/rate-limit counters are per real client (otherwise many users share one counter).
- [ ] `helmet` is on by default; the API only answers JSON and files, the web app is served by Netlify.

## 5. Netlify (web app)

- [ ] Point Netlify at the repo **root** and leave the UI "Base directory" **empty**: the root `netlify.toml` sets
      `base = "client"`, `command = "npm run build"`, `publish = "dist"` and the SPA redirect.
      (If you set the UI base directory to `client`, Netlify ignores the root `netlify.toml` — then add a `netlify.toml`
      inside `client/` with `publish = "dist"`, `command = "npm run build"` and the same `/* → /index.html 200` redirect,
      or add `client/public/_redirects` with the line `/*    /index.html   200`.)
- [ ] Environment variable: `VITE_API_URL=https://<your-api>.up.railway.app/api` (no trailing slash). Vite bakes it in at
      build time: **redeploy after changing it**.
- [ ] SPA routing: the redirect `/* → /index.html 200` makes deep links work. Check by opening
      `https://<your-site>.netlify.app/admin/verifications` directly and pressing F5 → the app loads, no 404.
      Same for `/reset-password?token=…`, `/pricing`, `/projects/<id>`.
- [ ] After the Netlify URL is known, add it to `CLIENT_ORIGIN` on Railway and redeploy the API if you had not yet.
- [ ] `CLIENT_ORIGIN` also builds password reset links (`/reset-password?token=…`), so its **first** entry must be the
      public site URL.

## 6. Seed (only on a new demo database)

- [ ] **Skip this section on any database with data to keep.**
- [ ] On a fresh demo database, from the Railway shell in `server`: set `SEED_ADMIN_PASSWORD` and `SEED_DEMO_PASSWORD`,
      then `SEED_ALLOW_PRODUCTION=yes npm run seed` once. Do not re-run it later.
- [ ] Change the demo passwords, or do not create demo accounts on a public site you intend to keep.

## 7. Smoke tests after deploy (in this order)

1. [ ] `GET /api/health` → ok.
2. [ ] Register a new owner on the Netlify site → login works.
3. [ ] Upload an ID file (Verification page) → the admin sees it in `/admin/verifications`, the owner sees only the status
       (`Document received`), and the file is **not** in the JSON export (`Settings → Download my data`).
4. [ ] Admin opens the owner's page (`/admin/users/:id`) → "Generate a reset link" → copy the link → open it in a private
       window → set a new password → log in with it. Open the link a second time → "link not valid".
5. [ ] Delete a test account (Settings → Delete account): old token gives `INVALID_TOKEN`, login gives `INVALID_CREDENTIALS`,
       ID file is gone from the Volume (`private/`), the admin sees the file row cleared.
6. [ ] Owner submits a project (with a proof) → admin approves → invest + confirm → declare revenue (with document) →
       admin pays out. Uploaded files still open after one more redeploy (Volume check).
7. [ ] Wait for the daily jobs to run at boot: no error lines in the Railway logs (`job <name>:` would show one).

## 8. Local checks before you push

```bash
npm --prefix server test          # unit tests, no DB
npm --prefix client run check:i18n
npm --prefix client run lint
npm --prefix client run build
npm --prefix server run selfcheck # needs the local MySQL; re-run the seed afterwards on the demo DB
```

Note: `npm --prefix server run seed` is a **demo reset**. Use it only on the local demo database.
