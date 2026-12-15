# µMENT — Deployment, Monitoring & Disaster Recovery

## 1. Deployment Architecture
µMENT deploys as a single **Cloudflare Worker with Static Assets** (`wrangler.jsonc`).
- Static frontend (`dist/`) serves from Cloudflare edge CDN with zero Worker CPU invocation.
- `/api/*` routes execute the Worker via `"run_worker_first": ["/api/*"]`, failing closed if Worker limits are reached.

## 2. Step-by-Step Deployment
1. Run quality & security gates:
   ```bash
   npm run lint
   npm run typecheck
   npm test
   npm run build
   npm run check:bundle
   ```
2. Create R2 buckets:
   ```bash
   npx wrangler r2 bucket create ument-evidence-staging
   npx wrangler r2 bucket create ument-evidence-prod
   ```
3. Apply Drizzle migrations to Turso:
   ```bash
   TURSO_DATABASE_URL="libsql://your-prod-db.turso.io" TURSO_AUTH_TOKEN="..." npm run db:migrate
   ```
4. Configure Worker encrypted secrets (never commit these):
   ```bash
   npx wrangler secret put TURSO_DATABASE_URL --env production
   npx wrangler secret put TURSO_AUTH_TOKEN --env production
   npx wrangler secret put WORKOS_CLIENT_ID --env production
   npx wrangler secret put WORKOS_API_KEY --env production
   npx wrangler secret put TURNSTILE_SECRET_KEY --env production
   ```
5. Deploy:
   ```bash
   npx wrangler deploy --env production
   ```
6. Provision the first coordinator via `docs/ADMIN_PROVISIONING.md` (normal sign-in -> confirm `role = 'user'` -> manual Turso `UPDATE users SET role = 'admin'`).

## 3. Backups & Restoration (RPO <= 1 Hour Target)
- `.github/workflows/backup.yml` runs hourly (`0 * * * *`) to export a full logical snapshot encrypted with AES-256-GCM (`BACKUP_ENCRYPTION_KEY`) and retains independent artifacts outside Cloudflare/Turso.
- Always run `npm run backup:export` immediately before any schema migration.
- To restore to a target database:
  ```bash
  TURSO_DATABASE_URL="libsql://target-restore.turso.io" TURSO_AUTH_TOKEN="..." npm run db:migrate
  RESTORE_DATABASE_URL="libsql://target-restore.turso.io" RESTORE_AUTH_TOKEN="..." BACKUP_ENCRYPTION_KEY="..." npm run backup:restore -- backups/ument-backup-<timestamp>.json.enc
  ```
- **R2 Evidence Note**: Database backups preserve R2 `evidence_files` metadata and keys; replicate critical R2 evidence objects independently (e.g. via `rclone` or secondary bucket sync) if physical object redundancy outside the primary Cloudflare account is required.

## 4. Rollback & Infrastructure Contingencies
- **Application rollback**: `npx wrangler rollback --env production`. Note that rolling back Worker code does not automatically revert database migrations—keep schema migrations backward-compatible.
- **Paid Contingency**: Cloudflare Workers Free imposes a **10 ms CPU limit per invocation** and **100,000 requests/day**. If staging k6 load testing reveals CPU overruns under burst traffic, upgrade to **Cloudflare Workers Paid ($5/month)** prior to opening registration for 500 participants.
