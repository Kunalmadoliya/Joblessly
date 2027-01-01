// One iteration is one person opening Today, Board and Emails, reading each for 5 to 15 seconds.
import http from "k6/http";
import { check, sleep } from "k6";
import { SharedArray } from "k6/data";
import exec from "k6/execution";

const BASES = __ENV.BASE_URLS.split(",");
if (!BASES.every((b) => /^http:\/\/(localhost|127\.0\.0\.1):/.test(b))) throw new Error("This test only runs against a local server.");

const sessions = new SharedArray("sessions", () => JSON.parse(open(__ENV.SESSIONS)));

const WARMUP_MS = 15_000;
const phase = () => (exec.instance.currentTestRunDuration < WARMUP_MS ? "warmup" : "steady");

export const options = {
  vus: Number(__ENV.VUS),
  duration: __ENV.DURATION || "45s",
  gracefulStop: "15s",
  summaryTrendStats: ["med", "p(95)", "p(99)", "max"],
  discardResponseBodies: true,
  // These never fail. They make k6 report the steady phase, and each address in it, separately.
  thresholds: {
    "http_req_duration{phase:steady}": ["max>=0"],
    "checks{phase:steady}": ["rate>=0"],
    ...Object.fromEntries(
      ["/app", "/app/board", "/app/emails", "/api/usage", "/api/jobs", "/api/feed", "/api/callbacks", "/api/pipeline", "/api/gmail", "/api/emails", "/api/inbox/sent"].map((p) => [
        `http_req_duration{phase:steady,name:${p}}`,
        ["max>=0"],
      ]),
    ),
  },
};

const PAGES = [
  ["/app", ["/api/usage", "/api/jobs", "/api/feed", "/api/callbacks", "/api/pipeline", "/api/gmail"]],
  ["/app/board", ["/api/pipeline"]],
  ["/app/emails", ["/api/emails", "/api/inbox/sent", "/api/gmail"]],
];

let cached = "";

function get(path) {
  return ["GET", BASES[__VU % BASES.length] + path, null, { headers: { Cookie: sessions[__VU % sessions.length] + cached }, redirects: 0, timeout: "15s", tags: { name: path, phase: phase() } }];
}

function keepSessionCache(res) {
  const name = "__Secure-better-auth.session_data";
  const c = res.cookies[name];
  if (c && c[0].value) cached = `; ${name}=${c[0].value}`;
}

const ok = (res) => check(res, { "status is 200": (r) => r.status === 200 }, { phase: phase() });

export default function () {
  // People don't all arrive on the same page, so spread the start over time and over pages.
  const first = __ITER === 0 ? Math.floor(Math.random() * PAGES.length) : 0;
  if (__ITER === 0) sleep(Math.random() * 10);
  for (const [page, apis] of PAGES.slice(first)) {
    ok(http.request(...get(page)));
    for (const res of http.batch(apis.map(get))) {
      ok(res);
      keepSessionCache(res);
    }
    sleep(5 + Math.random() * 10);
  }
}

export function handleSummary(data) {
  return { [__ENV.OUT]: JSON.stringify(data.metrics) };
}
