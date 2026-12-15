# µMENT — Environment Setup Guide (Firebase + Cloudinary + Cloudflare)

Copy `.env.example` to `.env` (for Vite frontend variables) and `.dev.vars` (for Wrangler local Worker secrets). Never commit `.env` or `.dev.vars` to Git.

## 1. Frontend Variables (`.env`)
| Variable | Purpose | Public/Secret |
|---|---|---|
| `VITE_APP_ORIGIN` | Frontend base URL (e.g. `http://localhost:5173`) | Public |
| `VITE_FIREBASE_API_KEY` | Firebase Web App API key | Public Web Config |
| `VITE_FIREBASE_AUTH_DOMAIN` | `<project-id>.firebaseapp.com` | Public Web Config |
| `VITE_FIREBASE_PROJECT_ID` | Firebase Project ID | Public Web Config |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | Firebase Sender ID | Public Web Config |
| `VITE_FIREBASE_APP_ID` | Firebase Web App ID | Public Web Config |
| `VITE_USE_FIREBASE_EMULATOR` | Set `true` ONLY for local Auth/Firestore emulators (`false` in staging/prod) | Public Flag |
| `VITE_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name for direct uploads | Public |

## 2. Cloudflare Worker Variables (`.dev.vars` locally / Cloudflare Secrets in Staging & Production)
| Variable | Purpose | Storage Method |
|---|---|---|
| `ENVIRONMENT` | `development`, `staging`, or `production` | `wrangler.jsonc` `vars` |
| `APP_ORIGIN` | Allowed origin | `wrangler.jsonc` `vars` |
| `FIREBASE_PROJECT_ID` | Same Firebase Project ID (used for JWT `aud`/`iss` verification) | `wrangler.jsonc` `vars` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name | `wrangler.jsonc` `vars` |
| `CLOUDINARY_API_KEY` | Cloudinary API key | `wrangler.jsonc` `vars` or `wrangler secret` |
| `CLOUDINARY_API_SECRET` | Cloudinary HMAC/SHA-1 signing secret | **SECRET ONLY** (`.dev.vars` / `wrangler secret put`) |

## 3. Maintenance CLI Script Variables (Optional)
- `GOOGLE_APPLICATION_CREDENTIALS`: Path to a Firebase Service Account JSON file used ONLY outside the browser by `npm run seed:firestore`, `npm run backup:export`, `npm run backup:restore`, and `npm run migrate:turso-to-firestore`.
- `BACKUP_ENCRYPTION_KEY`: Passphrase used by `scripts/backup-firestore.ts` for AES-256-GCM archive encryption.
- `CHALLENGE_START_DATE`: Official Challenge Day 1 date (`YYYY-MM-DD`, Asia/Kolkata) passed when running `npm run seed:firestore`.

## 4. Local Firebase Emulators (Requires JDK 21+)
```bash
# Terminal 1 (JDK 21+ required by firebase-tools@15.40.0)
npm run emulators
# Terminal 2
VITE_USE_FIREBASE_EMULATORS=true npm run dev
# Terminal 3
npm run dev:worker
```
