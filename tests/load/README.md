# µMENT Load Testing (Grafana k6)

## Guidelines
1. Always run against an isolated **staging** environment or local Firebase Emulators / Wrangler dev instance — NEVER against production.
2. Do not send high-volume synthetic bursts directly to Firebase Auth / Google OAuth sign-in endpoints; use pre-issued staging Firebase ID tokens in `staging-tokens.json`.
3. Target acceptance metrics (§16.9 / Performance Testing):
   - Duplicate daily submissions prevented by deterministic Firestore document IDs (`{enrollmentId}_day_{NN}`): **0**
   - Unexpected API / Firestore failure rate at peak (500 students + 500 visitors): **< 0.1%**
   - Ordinary API P95 latency: **< 1,000 ms**
   - Firestore operation P95 latency: **< 2,000 ms**
   - Free-tier Worker CPU limit overruns: **0** (Worker handles only `/api/media/*` & `/api/health`)

## Commands
```bash
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=public tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e FIRESTORE_URL=https://firestore.googleapis.com/v1/projects/<PROJECT_ID>/databases/(default)/documents -e SCENARIO=student_peak -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e FIRESTORE_URL=https://firestore.googleapis.com/v1/projects/<PROJECT_ID>/databases/(default)/documents -e SCENARIO=mixed_peak -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=media_sign_burst -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e FIRESTORE_URL=https://firestore.googleapis.com/v1/projects/<PROJECT_ID>/databases/(default)/documents -e SCENARIO=stress_1500 -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
```
