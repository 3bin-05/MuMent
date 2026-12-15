# µMENT — Deployment Guide (Firebase + Cloudinary + Cloudflare)

## 1. Pre-Deployment Checklist
1. Separate Firebase projects created for `staging` and `production`.
2. In Firebase Console -> **Authentication** -> **Sign-in method**, enable **Google**.
3. In Firebase Console -> **Authentication** -> **Settings** -> **Authorized domains**, add your Cloudflare staging/production custom domains (plus `*.workers.dev` or `*.pages.dev` preview domain if used).
4. In Firebase Console -> **Firestore Database**, create the `(default)` database in **Standard edition** (recommended region: `asia-south1` Mumbai for lowest latency in India).
5. In Cloudinary Console -> **Settings** -> **Security**, verify whether **PDF and ZIP files delivery** is enabled if students upload PDF evidence.

## 2. Deploy Firestore Rules and Indexes
```bash
npx firebase login
npx firebase use <your-firebase-project-id>
npx firebase deploy --only firestore:rules,firestore:indexes
```

## 3. Seed Initial Challenge Document & 30-Day Schedule
Run outside the browser using a Service Account JSON (`GOOGLE_APPLICATION_CREDENTIALS`) once official programme dates are confirmed:
```bash
ENVIRONMENT=production CHALLENGE_START_DATE=YYYY-MM-DD npm run seed:firestore -- --allow-production-challenge
```
Never hardcode unconfirmed dates in frontend source code before programme launch.

## 4. Configure Cloudflare Worker Secrets & Deploy
Update `wrangler.jsonc` `env.production.vars` (`APP_ORIGIN`, `FIREBASE_PROJECT_ID`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`), set your secret, build with production `.env` variables, and deploy:
```bash
npx wrangler secret put CLOUDINARY_API_SECRET --env production
npm run build
npm run check:bundle
npx wrangler deploy --env production
```

## 5. Post-Deploy Verification & Admin Promotion
1. Visit `/status` and verify `/api/health` returns `operational` for Worker, Firebase project, and Cloudinary signing.
2. Have the official programme coordinator sign in once via `/login` with Google.
3. Follow [docs/ADMIN_PROVISIONING.md](docs/ADMIN_PROVISIONING.md) to manually set `role: "admin"` on their verified `users/{uid}` document in Firebase Console.
4. Upload a test submission evidence image and confirm it resolves only through authenticated `/api/media/authorize-download` signed URLs.
