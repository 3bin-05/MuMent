# µMENT — System Architecture

## Overview
µMENT is a single-repository full-stack web application hosted on **Cloudflare Workers with Static Assets**.

```text
Students / Administrators / Public Visitors
                    │
                    ▼
          Cloudflare Edge Network
          (HTTPS, Headers, Static Assets CDN)
                    │
        ┌───────────┴───────────┐
        │ Static Routes         │ /api/* (run_worker_first)
        ▼                       ▼
  Static React SPA      Cloudflare Worker (Hono-free / lightweight router)
  (Lazy-loaded bundles)         │
        │               ┌───────┼───────┬──────────┐
        ▼               ▼       ▼       ▼          ▼
  WorkOS AuthKit      jose    Turso    R2       Turnstile
  (Google OAuth)      JWKS    libSQL  Private   Verify API
                                      Storage
```

## Key Architectural Boundaries
1. **Static Public Delivery**: Public pages (`/`, `/about`, `/how-it-works`, `/rules`, `/faq`, `/privacy`, `/terms`, `/contact`, `/status`) are served statically from edge assets without touching the Worker or Turso.
2. **Code Splitting**: Public routes do not load student or administrator portals; `/student/*` and `/admin/*` are lazily loaded via `React.lazy`.
3. **Fail-Closed API Layer**: `/api/*` routes are configured with `run_worker_first` in `wrangler.jsonc` so they never fall back to static HTML.
4. **Authentication vs Authorization**:
   - **WorkOS AuthKit** establishes verified user identity (`sub`, `sid`, verified email).
   - **Turso** stores `role` (`'user'` | `'admin'`) and `account_status` (`'active'` | `'disabled'`).
   - Every privileged request re-reads the user's current role from Turso.
5. **Private Storage**: Profile images and submission evidence live in private Cloudflare R2 buckets (`profiles/...`, `evidence/...`), accessed only via authenticated Worker endpoints enforcing ownership or `admin` role.
6. **Timezone Determinism**: Challenge dates and `[openAt, closeAt)` windows are precomputed in `challenge_days` using `Asia/Kolkata` and stored as UTC ISO timestamps. Server clock (`Date.now()`) is authoritative.
