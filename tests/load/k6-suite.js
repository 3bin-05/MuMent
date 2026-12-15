import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

/**
 * µMENT Grafana k6 Load & Stress Testing Suite (Firebase + Cloudinary + Cloudflare)
 *
 * Usage examples (against staging / Firebase Emulators ONLY — never run against production):
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=public tests/load/k6-suite.js
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e FIRESTORE_URL=https://firestore.googleapis.com/v1/projects/<PROJECT>/databases/(default)/documents -e SCENARIO=mixed_peak -e TOKENS_JSON=./staging-tokens.json tests/load/k6-suite.js
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=stress_1500 tests/load/k6-suite.js
 */

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:8787";
const FIRESTORE_URL = __ENV.FIRESTORE_URL || "";
const CHALLENGE_ID = __ENV.CHALLENGE_ID || "audere-26";
const SCENARIO = __ENV.SCENARIO || "mixed_peak";
const TOKENS = __ENV.TOKENS_JSON ? JSON.parse(open(__ENV.TOKENS_JSON)) : [];

const apiFailures = new Rate("api_failures");
const firestoreLatency = new Trend("firestore_op_ms");

const SCENARIOS = {
  public: {
    executor: "ramping-vus",
    startVUs: 50,
    stages: [
      { duration: "30s", target: 1000 },
      { duration: "2m", target: 1000 },
      { duration: "30s", target: 0 },
    ],
    exec: "publicVisitor",
  },
  student_normal: {
    executor: "constant-vus",
    vus: 100,
    duration: "5m",
    exec: "authenticatedStudent",
  },
  student_peak: {
    executor: "constant-vus",
    vus: 500,
    duration: "5m",
    exec: "authenticatedStudent",
  },
  mixed_peak: {
    executor: "constant-vus",
    vus: 1000,
    duration: "5m",
    exec: "mixedTraffic",
  },
  media_sign_burst: {
    executor: "shared-iterations",
    vus: 250,
    iterations: 500,
    maxDuration: "10s",
    exec: "mediaSignBurst",
  },
  stress_1500: {
    executor: "ramping-vus",
    startVUs: 100,
    stages: [
      { duration: "1m", target: 500 },
      { duration: "1m", target: 1000 },
      { duration: "2m", target: 1500 },
      { duration: "1m", target: 0 },
    ],
    exec: "mixedTraffic",
  },
  endurance: {
    executor: "constant-vus",
    vus: 250,
    duration: "60m",
    exec: "mixedTraffic",
  },
};

export const options = {
  scenarios: {
    active: SCENARIOS[SCENARIO] || SCENARIOS.mixed_peak,
  },
  thresholds: {
    http_req_failed: ["rate<0.001"],
    http_req_duration: ["p(95)<1000"],
    firestore_op_ms: ["p(95)<2000"],
    api_failures: ["rate<0.001"],
  },
};

function getIdentityForVu() {
  if (!TOKENS.length) return null;
  // Entries can be either raw ID token strings or { uid, token } objects
  const entry = TOKENS[(__VU - 1) % TOKENS.length];
  if (typeof entry === "string") {
    return { uid: null, token: entry };
  }
  return entry;
}

export function publicVisitor() {
  const res = http.get(`${BASE_URL}/`);
  check(res, { "public home 200": (r) => r.status === 200 });
  sleep(1);
}

export function authenticatedStudent() {
  const identity = getIdentityForVu();
  if (!identity || !FIRESTORE_URL || !identity.uid) {
    publicVisitor();
    return;
  }

  const enrollmentId = `${CHALLENGE_ID}_${identity.uid}`;
  const res = http.get(`${FIRESTORE_URL}/enrollments/${enrollmentId}`, {
    headers: { Authorization: `Bearer ${identity.token}` },
  });
  firestoreLatency.add(res.timings.duration);
  const ok = check(res, { "enrollment read 200": (r) => r.status === 200 });
  apiFailures.add(!ok);
  sleep(2);
}

export function mixedTraffic() {
  if (__VU % 2 === 0) {
    publicVisitor();
  } else {
    authenticatedStudent();
  }
}

export function mediaSignBurst() {
  const identity = getIdentityForVu();
  if (!identity) return;

  const payload = JSON.stringify({
    purpose: "submission_evidence",
    mimeType: "image/webp",
    fileSize: 220000,
    originalFilename: `burst-${__VU}-${__ITER}.webp`,
  });

  const res = http.post(`${BASE_URL}/api/media/sign-upload`, payload, {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${identity.token}`,
    },
  });
  const ok = check(res, {
    "signed upload 201": (r) => r.status === 201,
  });
  apiFailures.add(!ok);
}
