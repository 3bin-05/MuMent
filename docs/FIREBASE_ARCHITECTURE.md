# µMENT — Firebase & Cloudinary Architecture

```text
Students / Administrators / Public Visitors
                    │
                    ▼
        Cloudflare Edge CDN / Hosting
        (Static SPA + Security Headers)
                    │
      ┌─────────────┼─────────────┐
      │             │             │
      ▼             ▼             ▼
Firebase Auth   Cloud Firestore   Minimal Cloudflare Worker
(Google OAuth)  (Data & Rules)    (/api/media/* & /api/health)
                                         │
                                         ▼
                                    Cloudinary
                        (Signed uploads & private delivery)
```

## Key Architectural Principles
1. **Static Public Pages**: Zero Firestore reads and zero Firebase Auth calls for public visitors on `/`, `/about`, `/how-it-works`, `/rules`, `/faq`, `/privacy`, `/terms`, `/contact`.
2. **Client-to-Firestore with Deny-by-Default Rules**: All ordinary reads/writes flow directly through the Firebase Web SDK protected by `firestore.rules` (enforcing ownership, `role`, `accountStatus`, `request.time` IST windows, and immutable fields).
3. **Minimal Cloudflare Worker**: Handles only operations requiring secrets or server verification:
   - `POST /api/media/sign-upload` (verifies Firebase ID token via `jose` against Google JWKS + checks active user in Firestore REST API, returns signed Cloudinary upload params).
   - `POST /api/media/confirm-upload` (validates uploaded Cloudinary asset metadata).
   - `POST /api/media/authorize-download` (verifies owner or Firestore `admin` role, returns expiring signed Cloudinary `private_download_url`).
   - `DELETE /api/media/:evidenceId` (verifies owner, deletes unattached evidence from Cloudinary + Firestore).
   - `GET /api/health` (reports Worker/Firebase/Cloudinary configuration status).
4. **No Firebase Service Account Private Key Required**: The Worker verifies Firebase ID tokens via public Google JWKS (`https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com`) and calls Firestore REST API using the caller's own verified ID token (`Authorization: Bearer <idToken>`), so `firestore.rules` remains the single enforced authority.
