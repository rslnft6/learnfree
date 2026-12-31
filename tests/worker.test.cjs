const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
let worker, agentReport, cleanSubmission, cleanResourceSubmission, resourceAgentReport, researchEvidenceAgent, runAgentCycle;
test.before(async () => {
  ({ default: worker, agentReport, cleanSubmission, cleanResourceSubmission, resourceAgentReport, researchEvidenceAgent, runAgentCycle } = await import("../worker/index.mjs"));
});

test("Arabic interface starts in RTL and includes localized controls", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.match(html, /<html lang="ar" dir="rtl"/);
  assert.match(html, /دخول المساحات التعليمية/);
  assert.match(html, /تكريم علماء العالم/);
  assert.match(app, /Object\.assign\(dict\.ar/);
  assert.match(app, /supportedLanguages/);
});

function database({ duplicate = null, resourceDuplicate = null, approvedResources = [] } = {}) {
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
              if (sql.includes("FROM resource_submissions WHERE lower(source_url)")) return resourceDuplicate;
                if (sql.includes("FROM submissions WHERE id = ?")) return { status: "rejected", submitted_at: "2026-01-01", reviewed_at: "2026-01-02", rejection_reason: "Insufficient evidence", reviewer_note: "" };
                if (sql.includes("FROM resource_submissions WHERE id = ?")) return { status: "pending", submitted_at: "2026-01-01", reviewed_at: null, rejection_reason: "", reviewer_note: "" };
              if (sql === "SELECT id FROM rooms WHERE id = ?") return values[0] === "research-methods" ? { id: values[0] } : null;
              return null;
            },
            all: async () => {
              calls.push({ sql, values, operation: "all" });
              if (sql.includes("FROM resource_submissions WHERE status = 'approved'")) return { results: approvedResources };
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
        },
        all: async () => {
          calls.push({ sql, values: [], operation: "all" });
          return { results: [] };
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

test("research evidence agent retrieves source records without judging science", async () => {
  const originalFetch = global.fetch;
  global.fetch = async input => {
    assert.equal(new URL(input).origin, "https://api.openalex.org");
    return new Response(JSON.stringify({
      results: [{
        id: "https://openalex.org/W123",
        title: "A source-backed study",
        doi: "https://doi.org/10.1234/example",
        publication_year: 2025,
        authorships: [{ author: { display_name: "A. Researcher" } }],
        open_access: { is_oa: true },
        primary_location: { landing_page_url: "https://example.org/article" },
        cited_by_count: 12
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const result = await researchEvidenceAgent("quantum computing", "en");
    assert.equal(result.evidence.length, 1);
    assert.equal(result.evidence[0].title, "A source-backed study");
    assert.equal(result.evidence[0].open_access, true);
    assert.match(result.disclaimer, /not proof/);
  } finally {
    global.fetch = originalFetch;
  }
});

test("research evidence agent combines several open research providers", () => {
  const workerText = fs.readFileSync(path.join(__dirname, "..", "worker/index.mjs"), "utf8");
  assert.match(workerText, /api\.openalex\.org\/works/);
  assert.match(workerText, /api\.crossref\.org\/works/);
  assert.match(workerText, /europepmc\/webservices\/rest\/search/);
  assert.match(workerText, /zenodo\.org\/api\/records/);
  assert.match(workerText, /eutils\.ncbi\.nlm\.nih\.gov/);
  assert.match(workerText, /api\.datacite\.org\/dois/);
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
  assert.throws(() => cleanSubmission({ ...submission, source_url: "https://127.0.0.1/paper" }), /public HTTPS/);
  assert.throws(() => cleanSubmission({ ...submission, source_url: "https://[::1]/paper" }), /public HTTPS/);
});

test("resource submissions accept only supported kinds and public HTTPS URLs", () => {
  const submission = cleanResourceSubmission({
    title: "Open business course",
    type: "course",
    url: "https://example.org/course",
    description: "A freely available course for learners."
  });
  const report = resourceAgentReport(submission);
  assert.equal(submission.source_url, "https://example.org/course");
  assert.equal(report.purpose, "resource_metadata_checks_only");
  assert.equal(report.completeness, 100);
  assert.throws(() => cleanResourceSubmission({ title: "Open business course", type: "unknown", url: "https://example.org/course" }), /supported resource type/);
  assert.throws(() => cleanResourceSubmission({ title: "Open business course", type: "course", url: "http://example.org/course" }), /HTTPS/);
  assert.throws(() => cleanResourceSubmission({ title: "Open business course", type: "course", url: "https://user:pass@example.org/course" }), /HTTPS/);
});

test("search terms are normalized and saved for continuous learning", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/search/track", "POST", {
    term: "  Quantum   Physics ",
    lang: "en",
    useful_results: 12,
    free_links: 4
  }), { DB });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.term, "quantum physics");
  assert.ok(DB.calls.some(call =>
    call.sql.includes("INSERT INTO popular_search_terms")
    && call.values[0] === "quantum physics"
  ));
});

test("popular search endpoint returns ranked terms", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/search/popular?lang=ar"), { DB });
  assert.equal(response.status, 200);
  assert.ok(Array.isArray((await response.json()).terms));
});

test("normalized catalog migrations include identifiers, sync, and benchmarks", () => {
  const migration = fs.readFileSync(path.join(__dirname, "..", "worker/migrations/0011_global_catalog_core.sql"), "utf8");
  const seed = fs.readFileSync(path.join(__dirname, "..", "worker/migrations/0012_search_benchmark_seed.sql"), "utf8");
  assert.match(migration, /CREATE TABLE IF NOT EXISTS unified_records/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS source_sync_runs/);
  assert.match(migration, /CREATE TABLE IF NOT EXISTS search_benchmark_cases/);
  assert.match(migration, /CREATE UNIQUE INDEX IF NOT EXISTS unified_records_doi_unique/);
  assert.match(seed, /search_benchmark_cases/);
  assert.ok((seed.match(/\('bench-/g) || []).length >= 10);
});

test("global catalog exposes benchmark and sync status", async () => {
  const DB = database();
  const benchmark = await worker.fetch(makeRequest("/api/catalog/benchmark"), { DB });
  assert.equal(benchmark.status, 200);
  const benchmarkPayload = await benchmark.json();
  assert.equal(benchmarkPayload.scope, "benchmark suite");
  assert.ok(Array.isArray(benchmarkPayload.cases));

  const sync = await worker.fetch(makeRequest("/api/catalog/sync-status"), { DB });
  assert.equal(sync.status, 200);
  const syncPayload = await sync.json();
  assert.ok(Array.isArray(syncPayload.runs));
});

test("catalog coverage exposes source-index scope and limits", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/catalog/coverage"), { DB });
  assert.equal(response.status, 200);
  const coverage = await response.json();
  assert.equal(coverage.scope, "source-indexed catalog");
  assert.match(coverage.limits, /protected full text/);
  assert.ok(Object.prototype.hasOwnProperty.call(coverage, "approvedWorks"));
  assert.ok(Object.prototype.hasOwnProperty.call(coverage, "pendingWorks"));
  assert.ok(Object.prototype.hasOwnProperty.call(coverage, "achievements"));
});

test("global honors return source-indexed records only", async () => {
  const originalFetch = global.fetch;
  global.fetch = async input => {
    assert.equal(new URL(input).origin, "https://api.openalex.org");
    assert.equal(new URL(input).searchParams.get("cursor"), "*");
    return new Response(JSON.stringify({
      meta: { count: 1, next_cursor: "next-page" },
      results: [{
        id: "https://openalex.org/A1",
        display_name: "Example Scientist",
        works_count: 42,
        cited_by_count: 700,
        x_concepts: [{ level: 1, display_name: "Physics" }],
        last_known_institutions: [{ display_name: "Example University" }]
      }]
    }), { status: 200, headers: { "content-type": "application/json" } });
  };
  try {
    const DB = database();
    const response = await worker.fetch(makeRequest("/api/catalog/honors?cursor=*"), { DB });
    assert.equal(response.status, 200);
    const honors = await response.json();
    assert.equal(honors.scope, "live global tribute");
    assert.equal(honors.nextCursor, "next-page");
    assert.equal(honors.scholars[0].name, "Example Scientist");
    assert.equal(honors.scholars[0].institution, "Example University");
  } finally {
    global.fetch = originalFetch;
  }
});

test("health reports the configured D1 binding", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/health"), { DB });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, service: "learnfree-api", database: "connected" });
});

test("members can register and receive a 30-day session without storing the passphrase", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/members/register", "POST", {
    display_name: "Test Learner",
    secret: "a-long-secret-passphrase",
    language: "ar"
  }), { DB });
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.match(payload.token, /^[a-f0-9]{64}$/);
  assert.equal(payload.member.display_name, "Test Learner");
  assert.ok(DB.calls.some(call =>
    call.sql.includes("INSERT INTO member_profiles")
    && call.values.length === 4
  ));
  assert.ok(DB.calls.some(call =>
    call.sql.includes("INSERT INTO member_sessions")
    && call.values[0] !== payload.token
  ));
});

test("learning plan gives goal-specific free source steps without storing goals", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/learning/plan", "POST", {
    goal: "Learn Excel and analyze business data",
    level: "beginner"
  }), { DB });
  assert.equal(response.status, 200);
  const plan = await response.json();
  assert.equal(plan.title, "مسار Excel والمهارات الرقمية");
  assert.equal(plan.steps.length, 4);
  assert.ok(plan.steps.every(step => step.sourceUrl.startsWith("https://")));
  assert.equal(DB.calls.length, 0);
});

test("marketing agent reports catalog guidance without publishing or private credentials", async () => {
  const DB = database();
  const response = await worker.fetch(makeRequest("/api/agents/marketing"), { DB });
  assert.equal(response.status, 200);
  const report = await response.json();
  assert.equal(report.role, "marketing-coordinator");
  assert.equal(report.mode, "guided");
  assert.ok(report.actions.every(action => typeof action === "string"));
  assert.ok(!JSON.stringify(report).includes("ADMIN_TOKEN"));
});

test("scheduled discovery saves source-confirmed candidates for the public catalog", async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(JSON.stringify({
    results: [{
      id: "https://openalex.org/A123",
      display_name: "Example Researcher",
      works_count: 42,
      cited_by_count: 700
    }]
  }), { status: 200, headers: { "content-type": "application/json" } });
  try {
    const DB = database();
    const report = await runAgentCycle({ DB });
    assert.equal(report.discovered, 1);
    assert.equal(report.failures.length, 0);
    assert.ok(DB.calls.some(call =>
      call.sql.includes("INSERT OR IGNORE INTO scout_candidates")
      && call.values[0] === "oa-A123"
    ));
    assert.ok(DB.calls.some(call =>
      call.sql.includes("INSERT INTO agent_runs")
      &&       call.sql.includes("source_confirmed_catalog")
    ));
  } finally {
    global.fetch = originalFetch;
  }
});

test("assistant bundle assets are served with the WebGPU model host policy", async () => {
  const response = await worker.fetch(makeRequest("/dist/assistant.html"), {
    ASSETS: { fetch: async () => new Response("<main>assistant</main>") }
  });
  assert.equal(response.status, 200);
  const policy = response.headers.get("content-security-policy");
  assert.match(policy, /wasm-unsafe-eval/);
  assert.match(policy, /huggingface\.co/);
  assert.match(policy, /raw\.githubusercontent\.com/);

  const missing = await worker.fetch(makeRequest("/private/assistant.html"), {
    ASSETS: { fetch: async () => new Response("not found") }
  });
  assert.equal(missing.status, 404);
});

test("arXiv search uses the fixed provider endpoint without requiring D1", async () => {
  const originalFetch = global.fetch;
  const xml = `<?xml version="1.0"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>http://arxiv.org/abs/1234.56789v1</id>
        <title>A &amp; B study</title>
        <published>2025-01-02T00:00:00Z</published>
        <author><name>Researcher &amp; Co</name></author>
        <summary>Methods &lt; results.</summary>
      </entry>
      <entry><id>https://untrusted.example/paper</id><title>Ignored item</title></entry>
    </feed>`;
  global.fetch = async (input, options) => {
    assert.equal(new URL(input).origin, "https://export.arxiv.org");
    assert.equal(options.headers.Accept, "application/atom+xml");
    return new Response(xml, { headers: { "content-type": "application/atom+xml" } });
  };
  try {
    const response = await worker.fetch(makeRequest("/api/search/arxiv?q=climate%20change"), {});
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.results.length, 1);
    assert.equal(payload.results[0].title, "A & B study");
    assert.equal(payload.results[0].authors, "Researcher & Co");
    assert.equal(payload.results[0].abstract, "Methods < results.");
    assert.equal(payload.results[0].url, "https://arxiv.org/abs/1234.56789v1");
    assert.equal(payload.results[0].is_oa, true);

    const tooLong = await worker.fetch(makeRequest(`/api/search/arxiv?q=${"x".repeat(161)}`), {});
    assert.equal(tooLong.status, 400);
  } finally {
    global.fetch = originalFetch;
  }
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

test("research records are public only after a named reviewer confirms free access", async () => {
  const reviewPath = "/api/admin/submissions/abc123/review";
  const headers = { Authorization: "Bearer secret" };
  const unconfirmed = await worker.fetch(makeRequest(reviewPath, "POST", {
    decision: "approved"
  }, headers), { DB: database(), ADMIN_TOKEN: "secret" });
  assert.equal(unconfirmed.status, 400);

  const DB = database();
  const approved = await worker.fetch(makeRequest(reviewPath, "POST", {
    decision: "approved",
    free_access_confirmed: true,
    reviewer_name: "Dr. Reviewer"
  }, headers), { DB, ADMIN_TOKEN: "secret" });
  assert.equal(approved.status, 200);
  assert.ok(DB.calls.some(call => call.sql.includes("free_access_confirmed = ?") && call.values[4] === 1));
  assert.ok(DB.calls.some(call => call.sql.includes("INSERT INTO review_audit")));

  const publicDB = database();
  await worker.fetch(makeRequest("/api/library"), { DB: publicDB });
  assert.match(publicDB.calls.find(call => call.operation === "all").sql, /free_access_confirmed = 1/);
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

test("resource suggestions stay pending, duplicates are blocked, and only approved entries are public", async () => {
  const payload = {
    title: "Free business course",
    type: "course",
    url: "https://example.org/business",
    description: "Open course materials for independent learners."
  };
  const DB = database();
  const created = await worker.fetch(makeRequest("/api/resource-submissions", "POST", payload), { DB });
  const createdPayload = await created.json();
  assert.equal(created.status, 201);
  assert.equal(createdPayload.submission.status, "pending");
  assert.ok(DB.calls.some(call => call.sql.includes("INSERT INTO resource_submissions")));

  const duplicate = await worker.fetch(makeRequest("/api/resource-submissions", "POST", payload), {
    DB: database({ resourceDuplicate: { id: "existing" } })
  });
  assert.equal(duplicate.status, 409);

  const approvedResources = [{ title: "Reviewed course", source_url: "https://example.org/reviewed", kind: "course", description: "A reviewed resource." }];
  const publicDB = database({ approvedResources });
  const publicList = await worker.fetch(makeRequest("/api/resources"), { DB: publicDB });
  assert.deepEqual((await publicList.json()).resources, approvedResources);
  assert.match(publicDB.calls.find(call => call.operation === "all").sql, /free_access_confirmed = 1/);
});

test("resource review queue and decisions require moderator authorization", async () => {
  const unauthorized = await worker.fetch(makeRequest("/api/admin/resource-submissions"), {
    DB: database(),
    ADMIN_TOKEN: "secret"
  });
  assert.equal(unauthorized.status, 401);

  const reviewPath = "/api/admin/resource-submissions/abc123/review";
  const headers = { Authorization: "Bearer secret" };
  const unconfirmed = await worker.fetch(makeRequest(reviewPath, "POST", {
    decision: "approved"
  }, headers), { DB: database(), ADMIN_TOKEN: "secret" });
  assert.equal(unconfirmed.status, 400);

  const DB = database();
  const response = await worker.fetch(makeRequest(reviewPath, "POST", {
    decision: "approved",
    free_access_confirmed: true,
    reviewer_name: "Dr. Reviewer"
  }, headers), { DB, ADMIN_TOKEN: "secret" });
  assert.equal(response.status, 200);
  assert.match((await response.json()).status, /approved/);
  assert.ok(DB.calls.some(call => call.sql.includes("free_access_confirmed = ?") && call.values[4] === 1));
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

test("rejections require reasons and tracking reveals only request status", async () => {
  const headers = { Authorization: "Bearer secret" };
  const missingReason = await worker.fetch(makeRequest("/api/admin/submissions/abc123/review", "POST", {
    decision: "rejected",
    reviewer_name: "Dr. Reviewer"
  }, headers), { DB: database(), ADMIN_TOKEN: "secret" });
  assert.equal(missingReason.status, 400);

  const id = "123e4567-e89b-12d3-a456-426614174000";
  const tracked = await worker.fetch(makeRequest(`/api/submissions/${id}/status`), { DB: database() });
  assert.equal(tracked.status, 200);
  assert.equal((await tracked.json()).rejection_reason, "Insufficient evidence");
});

test("public submissions are rate limited", async () => {
  const DB = database();
  let last;
  for (let index = 0; index < 4; index++) {
    last = await worker.fetch(makeRequest("/api/submissions", "POST", {
      title: "A sufficiently complete paper title",
      source_url: "https://example.org/paper",
      abstract: "A detailed abstract."
    }, { "CF-Connecting-IP": "203.0.113.10" }), { DB });
  }
  assert.equal(last.status, 429);
});

test("moderator routes reject missing credentials and static assets are allowlisted", async () => {
  const DB = database();
  const unauthorized = await worker.fetch(makeRequest("/api/admin/submissions"), { DB, ADMIN_TOKEN: "secret" });
  assert.equal(unauthorized.status, 401);

  const audit = await worker.fetch(makeRequest("/api/admin/review-audit", "GET", undefined, { Authorization: "Bearer secret" }), {
    DB: database(),
    ADMIN_TOKEN: "secret"
  }, undefined, { Authorization: "Bearer secret" });
  assert.equal(audit.status, 200);

  const assets = { fetch: async request => new Response(new URL(request.url).pathname) };
  const app = await worker.fetch(makeRequest("/index.html"), { ASSETS: assets });
  assert.match(app.headers.get("content-security-policy"), /https:\/\/api\.archives-ouvertes\.fr/);
  assert.match(app.headers.get("content-security-policy"), /https:\/\/archive\.org/);
  assert.equal(await app.text(), "/index.html");
  const privateFile = await worker.fetch(makeRequest("/README.md"), { ASSETS: assets });
  assert.equal(privateFile.status, 404);
});
