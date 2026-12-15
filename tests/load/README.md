# µMENT Load Testing (Grafana k6)

## Guidelines
1. Always run against an isolated **staging** environment (`staging.ument.example.com`) or local Wrangler dev instance — NEVER against production.
2. Do not send high-volume synthetic bursts directly to WorkOS or Google OAuth endpoints; use pre-issued staging test session tokens in `staging-tokens.json`.
3. Target acceptance metrics (§16.9):
   - Duplicate daily submissions: **0**
   - Unexpected API failure rate at peak (500 students + 500 visitors): **< 0.1%**
   - Ordinary API P95 latency: **< 1,000 ms**
   - Submission confirmation P95 latency: **< 3,000 ms**
   - Free-tier Worker CPU limit overruns: **0**

## Commands
```bash
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=public tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=student_peak -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=mixed_peak -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=submission_burst -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=duplicate_storm -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=stress_1500 -e TOKENS_JSON=staging-tokens.json tests/load/k6-suite.js
```
