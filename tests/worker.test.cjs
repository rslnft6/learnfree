const test = require("node:test");
const assert = require("node:assert/strict");
let worker, agentReport, cleanSubmission;
test.before(async () => {
  ({ default: worker, agentReport, cleanSubmission } = await import("../worker/index.mjs"));
});

function database({ duplicate = null } = {}) {
  const calls = [];
  return {
    calls,
    prepare(sql) {
      return {
        bind(...values) {
          return {
            first: async () => {
              calls.push({ sql, values, operation: "first" });
              if (sql === "SELECT 1 AS ok") return { ok: 1 };
              if (sql.includes("FROM submissions WHERE lower(doi)")) return duplicate;
              if (sql === "SELECT id FROM rooms WHERE id = ?") return values[0] === "research-methods" ? { id: values[0] } : null;
              return null;
            },
            all: async () => {
              calls.push({ sql, values, operation: "all" });
              return { results: [] };
            },
            run: async () => {
              calls.push({ sql, values, operation: "run" });
              return { meta: { changes: 1, last_row_id: 17 } };
            }
          };
        },
        first: async () => {
          calls.push({ sql, values: [], operation: "first" });
          return { ok: 1 };
        }
      };
    }
  };
}

const makeRequest = (path, method = "GET", body, headers = {}) => new Request(`https://learnfree.example${path}`, {
  method,
  headers: { ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
  body: body === undefined ? undefined : JSON.stringify(body)
});

test("metadata assistant reports completeness without judging research quality", () => {
  const submission = cleanSubmission({
    title: "A sufficiently complete paper title",
    authors: "A. Researcher",
    doi: "https://doi.org/10.1234/example",
    source_url: "https://example.org/paper",
    abstract: "A detailed abstract describing the research and its context. ".repeat(2)
  });
  const report = agentReport(submission);
  assert.equal(submission.doi, "10.1234/example");
  assert.equal(report.purpose, "metadata_completeness_only");
  assert.equal(report.completeness, 100);
  assert.equal(report.checks.length, 5);
  assert.throws(() => cleanSubmission({ ...submission, source_url: "javascript:alert(1)" }), /HTTP or HTTPS/);
});

test("health reports the configured D1 binding", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/health"), { DB });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "learnfree-api", database: "connected" });
});

test("research proposals enter a pending human-review queue", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/submissions", "POST", {
    title: "A new research paper for consideration",
    authors: "A. Researcher",
    doi: "10.5555/sample",
    source_url: "https://example.org/paper",
    abstract: "A description supplied by a contributor, to be checked by an editor."
  }), { DB });
  const payload = await response.json();
  assert.equal(response.status, 201);
  assert.equal(payload.submission.status, "pending");
  assert.equal(payload.submission.agent_report.purpose, "metadata_completeness_only");
  assert.match(DB.calls.find(call => call.operation === "run").sql, /INSERT INTO submissions/);
});

test("duplicate DOI proposals and cross-origin writes are rejected", async () => {
  const DB = database({ duplicate: { id: "existing" } });
  const response = await worker.fetch(makeRequest("/api/submissions", "POST", {
    title: "A paper with a duplicate DOI",
    source_url: "https://example.org/paper",
    doi: "10.1234/reused"
  }), { DB });
  assert.equal(response.status, 409);

  const crossOrigin = await worker.fetch(makeRequest("/api/rooms/research-methods/messages", "POST", {
    author: "Learner", body: "A question"
  }, { Origin: "https://attacker.example" }), { DB });
  assert.equal(crossOrigin.status, 403);
});

test("room messages are validated and saved only to existing rooms", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/rooms/research-methods/messages", "POST", {
    author: "Learner", body: "How do you reproduce this result?"
  }), { DB });
  assert.equal(response.status, 201);
  assert.ok(DB.calls.some(call => call.sql.includes("INSERT INTO messages")));

  const tooLong = await worker.fetch(makeRequest("/api/rooms/research-methods/messages", "POST", {
    author: "Learner", body: "x".repeat(2001)
  }), { DB });
  assert.equal(tooLong.status, 400);
});

test("moderator routes reject missing credentials and static assets are allowlisted", async () => {
  const DB = database();
  const unauthorized = await worker.fetch(makeRequest("/api/admin/submissions"), { DB, ADMIN_TOKEN: "secret" });
  assert.equal(unauthorized.status, 401);

  const assets = { fetch: async request => new Response(new URL(request.url).pathname) };
  const app = await worker.fetch(makeRequest("/index.html"), { ASSETS: assets });
  assert.equal(await app.text(), "/index.html");
  const privateFile = await worker.fetch(makeRequest("/README.md"), { ASSETS: assets });
  assert.equal(privateFile.status, 404);
});
