# µMENT — Cloudinary Setup & Private Evidence Architecture

## 1. Upload Architecture (Signed Direct Upload)
1. Client compresses image to WebP via `browser-image-compression` (Profile avatar: <= 500 KB; Evidence image: target 200–400 KB, max 1 MB; PDF up to 2 MB).
2. Client calls `POST /api/media/sign-upload` with Firebase ID token (`Authorization: Bearer <idToken>`).
3. Cloudflare Worker:
   - Cryptographically verifies the Firebase ID token.
   - Reads `users/{uid}` via Firestore REST API to verify `accountStatus == "active"`.
   - Enforces upload limits & generates a randomized `public_id`: `ument/{env}/{purpose}/{uid}/{uuid}`.
   - Uses `type: "authenticated"` for `submission_evidence` (and `type: "upload"` for `profile_avatar` in `ument/{env}/avatars/{uid}/`).
   - Signs upload parameters using `CLOUDINARY_API_SECRET` (SHA-1) and returns `{ evidenceId, cloudName, apiKey, timestamp, signature, publicId, uploadType, resourceType, allowedFormats }`.
4. Browser uploads directly to `https://api.cloudinary.com/v1_1/{cloudName}/{resourceType}/upload`.
5. Client calls `POST /api/media/confirm-upload` to record validated asset metadata (`cloudinaryAssetId`, `publicId`, `format`, `bytes`) in Firestore `evidence/{evidenceId}`.

## 2. Private Evidence Retrieval
- Submission evidence uses `delivery_type: "authenticated"` so unauthenticated CDN requests return `401/404`.
- To inspect evidence, the owning student or a verified admin calls `POST /api/media/authorize-download`.
- The Worker verifies the Firebase ID token, checks `evidence/{evidenceId}` & `users/{uid}` via Firestore REST API (`ownerUid == uid` or `role == "admin"`), and returns a **time-limited (5-minute) signed Cloudinary `private_download_url`** (`expires_at` + SHA-1 signature).

## 3. Free Plan & PDF Limitation Note
- Standard Cloudinary free accounts sometimes disable **PDF & ZIP delivery** by default under **Settings → Security → PDF and ZIP files delivery**. Enable that setting if PDFs are needed, or students can provide an external evidence link (optional evidence never blocks submissions).
