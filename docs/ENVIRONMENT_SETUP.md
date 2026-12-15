# µMENT — Environment Setup Guide

## 1. Local Development Setup
1. Install Node.js 20+ (tested on Node 26.3.1 / npm 12.0.2).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.dev.vars` (for Wrangler Worker) and `.env` (for Drizzle Kit / Vite):
   ```bash
   cp .env.example .dev.vars
   cp .env.example .env
   ```
4. Apply database migrations to your local SQLite/Turso database:
   ```bash
   npm run db:migrate
   ```
5. To run with WorkOS AuthKit locally, configure `VITE_WORKOS_CLIENT_ID`, `VITE_WORKOS_REDIRECT_URI=http://localhost:5173/auth/callback`, `WORKOS_CLIENT_ID`, and `WORKOS_API_KEY`.
   To run completely offline without external credentials, set `ENVIRONMENT=development`, `ENABLE_DEV_AUTH_BYPASS=true`, and a 32+ char `DEV_JWT_SECRET` in `.dev.vars` (automatically blocked whenever `ENVIRONMENT=production`).

## 2. Staging Environment (Isolated)
- Separate Turso database (`ument-staging`), separate R2 bucket (`ument-evidence-staging`), separate WorkOS staging client ID.
- Deploy via `npx wrangler deploy --env staging`.
- Never point staging secrets at production Turso or production R2.

## 3. Production Environment
- Production Turso database (`ument-production`) with strong operator-only auth token.
- Production R2 bucket (`ument-evidence-prod`) with private access only (no public dev URLs).
- Production WorkOS AuthKit with Google OAuth + MFA enabled for admin accounts.
- Production Cloudflare Turnstile widget keys.
- `ENABLE_DEV_AUTH_BYPASS` MUST remain unset / `false`.
