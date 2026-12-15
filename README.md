# µMENT — AUDERE ’26 Consistency & Upskilling Platform

**µMENT** is the official 30-day consistency and upskilling platform for **AUDERE ’26**, built for **µLearn SBC** (the campus chapter of µLearn Foundation at Sree Buddha College of Engineering).

## Architecture
- **Frontend**: React 19, TypeScript (strict), Vite, Tailwind CSS, Radix UI primitives, React Router, TanStack Query, React Hook Form + Zod, Recharts, ExcelJS (Web Worker), Motion.
- **Authentication**: Firebase Authentication (`GoogleAuthProvider` Google OAuth) with persistent session state and real-time account observation.
- **Database & Authorization**: Cloud Firestore (`firestore.rules` + `firestore.indexes.json`) enforcing deny-by-default permissions, `request.time` IST submission window boundaries, deterministic document IDs, and immutable user roles.
- **Media Storage**: Cloudinary (signed direct uploads; private `authenticated` delivery for student evidence unlocked only via expiring Worker-signed URLs).
- **Hosting & Trusted Signing Layer**: Cloudflare Workers with Static Assets (`wrangler.jsonc`) serving public/frontend assets on CDN and isolating `/api/media/*` + `/api/health`.

## Security & Role Model
- Strictly two application roles exist: `user` and `admin`.
- Every newly registered account always receives `role: "user"`, enforced in both `AuthProvider` atomic provisioning and `firestore.rules`.
- Administrator promotion and revocation happen **exclusively** through manual Firebase Console database updates (see [docs/ADMIN_PROVISIONING.md](docs/ADMIN_PROVISIONING.md)).

## Quick Start
```bash
npm install
cp .env.example .env
cp .env.example .dev.vars
# Fill VITE_FIREBASE_*, FIREBASE_PROJECT_ID, and CLOUDINARY_* values
npm run dev          # Frontend Vite server (:5173)
npm run dev:worker   # Local Cloudflare Worker (:8787) for /api/media/* & /api/health
```

See `docs/` for Firebase architecture, Firestore schema, Security Rules, Cloudinary setup, manual admin provisioning, deployment, and readiness documentation.
