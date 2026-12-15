import http from "k6/http";
import { check, sleep } from "k6";
import { Rate, Trend } from "k6/metrics";

/**
 * µMENT Grafana k6 Load & Stress Testing Suite
 *
 * Usage examples (against staging ONLY — never run against production):
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=public tests/load/k6-suite.js
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=mixed_peak -e TOKENS_JSON=./staging-tokens.json tests/load/k6-suite.js
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=submission_burst -e TOKENS_JSON=./staging-tokens.json tests/load/k6-suite.js
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=stress_1500 tests/load/k6-suite.js
 *   k6 run -e BASE_URL=https://staging.ument.example.com -e SCENARIO=endurance tests/load/k6-suite.js
 */

const BASE_URL = __ENV.BASE_URL || "http://127.0.0.1:8787";
const SCENARIO = __ENV.SCENARIO || "mixed_peak";
const TOKENS = __ENV.TOKENS_JSON ? JSON.parse(open(__ENV.TOKENS_JSON)) : [];

const apiFailures = new Rate("api_failures");
const submissionDuration = new Trend("submission_confirmation_ms");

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
  submission_burst: {
    executor: "shared-iterations",
    vus: 250,
    iterations: 500,
    maxDuration: "10s",
    exec: "submissionBurst",
  },
  duplicate_storm: {
    executor: "per-vu-iterations",
    vus: 50,
    iterations: 5,
    exec: "duplicateIdempotencyStorm",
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
    http_req_failed: ["rate<0.001"], // < 0.1% unexpected failure target
    http_req_duration: ["p(95)<1000"], // Ordinary API P95 < 1s
    submission_confirmation_ms: ["p(95)<3000"], // Submission P95 < 3s
    api_failures: ["rate<0.001"],
  },
};

function getTokenForVu() {
  if (!TOKENS.length) return null;
  return TOKENS[(__VU - 1) % TOKENS.length];
}

export function publicVisitor() {
  const res = http.get(`${BASE_URL}/`);
  check(res, { "public home 200": (r) => r.status === 200 });
  sleep(1);
}

export function authenticatedStudent() {
  const token = getTokenForVu();
  if (!token) {
    publicVisitor();
    return;
  }
  const res = http.get(`${BASE_URL}/api/student/dashboard`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const ok = check(res, { "dashboard 200": (r) => r.status === 200 });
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

export function submissionBurst() {
  const token = getTokenForVu();
  if (!token) return;

  const key = `k6-burst-${__VU}-${__ITER}`;
  const payload = JSON.stringify({
    activityDescription: `Load test activity entry for VU ${__VU} iteration ${__ITER}.`,
    learningSummary: "Automated k6 burst validation.",
    linkedinPostUrl: `https://www.linkedin.com/posts/k6-${__VU}-${__ITER}`,
    declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
    tasks: [{ title: "k6 Load Test µLearn Task", taskUrl: "", description: "" }],
  });

  const res = http.post(`${BASE_URL}/api/submissions`, payload, {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": key,
    },
  });
  submissionDuration.add(res.timings.duration);
  const ok = check(res, {
    "submission committed or safe conflict": (r) => r.status === 201 || r.status === 409,
  });
  apiFailures.add(!ok);
}

export function duplicateIdempotencyStorm() {
  const token = getTokenForVu();
  if (!token) return;

  const stableKey = `k6-idempotent-storm-${__VU}`;
  const payload = JSON.stringify({
    activityDescription: `Idempotent storm check VU ${__VU}.`,
    linkedinPostUrl: `https://www.linkedin.com/posts/k6-idem-${__VU}`,
    declaredHashtags: ["#uMENT", "#uLearnSBC", "#AUDERE26"],
    tasks: [{ title: "Idempotency Task", taskUrl: "", description: "" }],
  });

  const res = http.post(`${BASE_URL}/api/submissions`, payload, {
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      "Idempotency-Key": stableKey,
    },
  });
  check(res, {
    "idempotent replay consistent": (r) => r.status === 201 || r.status === 409,
  });
}
