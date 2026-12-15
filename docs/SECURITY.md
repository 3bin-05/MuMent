# µMENT — Security Architecture & Controls

## Authentication & Authorization
- **Identity**: WorkOS AuthKit (Google OAuth) with PKCE on the frontend and cryptographic JWT signature + issuer + expiry verification on the Worker via `jose` (`createRemoteJWKSet` against `https://api.workos.com/sso/jwks/{clientId}`).
- **Authorization**: Turso `users.role` (`CHECK (role IN ('user', 'admin')) DEFAULT 'user'`) and `users.account_status` (`'active' | 'disabled'`). Re-queried on every protected Worker invocation.
- **No Privilege Escalation**: `.strict()` Zod schemas reject unexpected fields (`role: 'admin'`); existing roles are never overwritten during login sync; manual Turso SQL is the sole admin promotion path.

## Data & Network Controls
- **No Client Secrets**: `TURSO_AUTH_TOKEN`, `WORKOS_API_KEY`, `TURNSTILE_SECRET_KEY`, `R2_SECRET_ACCESS_KEY` exist only in Worker environment secrets, verified via `npm run check:bundle`.
- **SQL Injection**: Drizzle ORM parameterized queries throughout; `PRAGMA foreign_keys = ON`.
- **XSS & Headers**: `public/_headers` sets strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Cache-Control: no-store, private` on portal routes.
- **BOLA Prevention**: Every student resource (`/api/submissions/:id`, `/api/goals/:id`, `/api/evidence/:id`, `/api/notifications/:id`) validates ownership against `user.id` or `enrollment.userId`.
- **No SSRF**: Submitted LinkedIn and µLearn task URLs are validated strictly by scheme and exact approved hostnames (`linkedin.com`, `www.linkedin.com`, `in.linkedin.com`) and never fetched automatically by the server.
- **Upload Security**: Private R2 keys use `crypto.randomUUID()`, size limits (500 KB avatar, 1 MB image, 2 MB PDF), MIME allowlist, and binary magic-byte verification (rejecting HTML/SVG/executables). Malware scanning is not available in the serverless free tier and is documented as a limitation mitigated by strict file-type allowlisting and attachment download headers for PDFs.
- **Rate Limiting**: Shared Turso-backed atomic per-`userId` buckets (`60/min` reads, `5/min` profile updates, `10/min` submissions, `5/min` evidence auth, `2/min` admin exports) to protect shared college Wi-Fi networks from IP-wide blocking.
- **Bot Protection**: Cloudflare Turnstile verified server-side during onboarding registration and daily submissions when `TURNSTILE_SECRET_KEY` is configured.
- **Spreadsheet Formula Injection**: All CSV and Excel export cells pass through `sanitizeSpreadsheetCell` to neutralize leading `=`, `+`, `-`, `@`, `\t`, `\r`.
