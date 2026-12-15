# µMENT — AUDERE ’26 Consistency & Upskilling Platform

**µMENT** is the official 30-day consistency and upskilling platform for **AUDERE ’26**, built for **µLearn SBC** (the campus chapter of µLearn Foundation at Sree Buddha College of Engineering).

## Architecture
- **Frontend**: React 19, TypeScript (strict), Vite, Tailwind CSS, Radix UI primitives, React Router, TanStack Query, React Hook Form + Zod, Recharts, ExcelJS (Web Worker), Motion.
- **Serverless Backend & Hosting**: Cloudflare Workers with Static Assets (`wrangler.jsonc`, fail-closed `/api/*` routing).
- **Authentication**: WorkOS AuthKit (Google OAuth) + cryptographic JWKS verification (`jose`).
- **Database**: Turso (libSQL) via `@libsql/client/web` and Drizzle ORM.
- **Object Storage**: Private Cloudflare R2 (`R2_BUCKET` native binding).
- **Bot Protection**: Cloudflare Turnstile.

## Security & Role Model
- Strictly two application roles exist: `user` and `admin`.
- Every newly registered account defaults to `user` at both API and database levels.
- Administrator promotion and revocation happen **exclusively** through manual Turso database operations (see [docs/ADMIN_PROVISIONING.md](docs/ADMIN_PROVISIONING.md)).

## Quick Start
```bash
npm install
cp .env.example .dev.vars
npm run dev:worker
```

See `docs/` for architecture, database schema, API reference, security, deployment, testing, and readiness documentation.
