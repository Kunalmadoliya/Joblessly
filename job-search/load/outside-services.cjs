/* eslint-disable @typescript-eslint/no-require-imports -- node -r needs CommonJS */
// Loaded into the app before it starts (node -r). Times every call to an outside service.
// With JOBS_REAL=1, OpenAI, Tavily and company sites are really called. Otherwise they are faked, using the
// delays in timings.json. ImageKit is always faked, so no file is ever stored.
const { appendFileSync, readFileSync } = require("node:fs");
const { join } = require("node:path");
const dns = require("node:dns/promises");

const REAL = process.env.JOBS_REAL === "1";
const LOG = process.env.JOBS_LOG;
const DELAYS = JSON.parse(readFileSync(join(__dirname, "timings.json"), "utf8"));
const PDF = readFileSync(process.env.JOBS_RESUME);
const realFetch = globalThis.fetch;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (body) => new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });

const PROMPTS = [
  ["You map a company name", "ai: guess website", (u) => ({ domain: `${/Company: (\S+)/.exec(u)[1].toLowerCase()}.test` })],
  ["You brief a job seeker", "ai: write summary", () => ({ summary: "Makes software.", industry: "Software", sizeHint: "Not stated", hiringRoles: ["Developer"] })],
  ["You classify one uploaded document", "ai: check it's a resume", () => ({ document_type: "resume", is_resume: true, confidence: 0.98, reason: "Resume" })],
  [
    "You turn a resume into",
    "ai: read resume",
    () => ({
      isResume: true, name: "Test Person", headline: "Developer", targetRoles: "Developer", signature: "Test Person", phone: "+91 98765 43210",
      facts: ["Built a billing service", "Ran a campus coding club"], city: "Pune", currentRole: "Developer at Example", portfolioUrl: "", skills: "React, Node.js", candidateType: "fresher", education: "B.Tech",
    }),
  ],
];

function plan(url, body) {
  const { hostname, pathname } = url;
  if (hostname.endsWith("imagekit.io") || hostname === "ik.example.test") {
    if (hostname === "ik.example.test") return ["storage: download file", () => new Response(PDF)];
    const id = decodeURIComponent(pathname.split("/")[3] ?? "");
    return ["storage: check file", () => json({ fileId: id, filePath: `/resumes/${id}/resume.pdf`, size: PDF.length, mime: "application/pdf", isPrivateFile: true })];
  }
  if (hostname === "api.openai.com") {
    if (pathname.endsWith("/embeddings")) return ["ai: embeddings", () => json({ data: [].concat(JSON.parse(body).input).map((_, index) => ({ index, embedding: Array(1536).fill(0.01) })) })];
    if (pathname.endsWith("/responses")) return ["ai: web search", () => json({ output: [{ type: "message", content: [{ type: "output_text", text: '{"website":null,"contacts":[]}' }] }] })];
    const { messages } = JSON.parse(body);
    const [, name, reply] = PROMPTS.find(([p]) => messages[0].content.startsWith(p)) ?? [];
    if (name) return [name, () => json({ choices: [{ message: { content: JSON.stringify(reply(messages[1].content)) } }] })];
  }
  if (hostname === "api.tavily.com") {
    const b = JSON.parse(body);
    if (pathname === "/map") return ["tavily: list pages", () => json({ results: ["contact", "careers", "about"].map((p) => `${b.url.replace(/\/$/, "")}/${p}`) })];
    // No phone number, like most sites, so the app goes on to the web search step.
    return ["tavily: read pages", () => json({ results: b.urls.map((u) => ({ url: u, raw_content: `# Company\n${"We make software for small businesses in India. ".repeat(60)}\nhr@${new URL(u).hostname}` })) })];
  }
  if (hostname === "localhost" || hostname === "127.0.0.1") return null;
  return ["open website", () => new Response(`<html><title>x</title><body>${hostname}</body></html>`, { headers: { "content-type": "text/html" } })];
}

globalThis.fetch = async function (input, init) {
  const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
  const p = plan(url, init?.body);
  if (!p) return realFetch(input, init);
  const [name, fake] = p;
  const start = Date.now();
  let status = "error";
  try {
    let res;
    if (REAL && !name.startsWith("storage")) {
      res = await realFetch(input, init);
      // Wait for the whole answer, so the time covers more than the first byte.
      if (name !== "open website") res = new Response(await res.arrayBuffer(), { status: res.status, headers: { "content-type": res.headers.get("content-type") ?? "" } });
    } else {
      if (DELAYS[name] === undefined) throw new Error(`No delay for ${name}`);
      await wait(DELAYS[name] * (0.75 + Math.random() * 0.5));
      res = fake();
    }
    status = res.status;
    return res;
  } finally {
    appendFileSync(LOG, JSON.stringify({ name, start, ms: Date.now() - start, status, host: name === "open website" ? url.hostname : undefined }) + "\n");
  }
};

for (const [fn, value] of [["lookup", [{ address: "93.184.215.14", family: 4 }]], ["resolveMx", [{ exchange: "mail.test", priority: 1 }]]]) {
  const real = dns[fn];
  dns[fn] = (host, ...rest) => (host.endsWith(".test") ? Promise.resolve(value) : real.call(dns, host, ...rest));
}

// Counts database queries, and can add the travel time of a database in another region.
const DB_DELAY = Number(process.env.DB_DELAY_MS ?? 0);
const { Client } = require("pg");
const realQuery = Client.prototype.query;
Client.prototype.query = function (...args) {
  const sql = args[0]?.text ?? args[0];
  if (typeof sql === "string") appendFileSync(LOG, JSON.stringify({ name: "database query", start: Date.now(), ms: DB_DELAY, status: 200 }) + "\n");
  // The pool passes a callback to some queries and expects a promise from others.
  if (!DB_DELAY) return realQuery.apply(this, args);
  if (typeof args.at(-1) === "function" || typeof args[0]?.callback === "function") {
    setTimeout(() => realQuery.apply(this, args), DB_DELAY);
    return undefined;
  }
  return wait(DB_DELAY).then(() => realQuery.apply(this, args));
};
