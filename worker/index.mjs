const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "DENY"
};
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "img-src 'self' data:",
  "style-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "connect-src 'self' https://api.openalex.org https://api.crossref.org https://www.ebi.ac.uk https://eutils.ncbi.nlm.nih.gov https://api.openaire.eu https://api.archives-ouvertes.fr https://openlibrary.org https://archive.org https://api.datacite.org https://zenodo.org https://www.wikidata.org https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com",
  "upgrade-insecure-requests"
].join("; ");
const MAX_BODY_BYTES = 12_000;
const ROOM_ID = /^[a-z0-9][a-z0-9-]{1,39}$/;
const RESOURCE_TYPES = new Set(["research", "book", "course", "dataset", "scholar", "heritage"]);
const TRACKING_ID = /^[a-f0-9-]{36}$/i;
const abuseWindows = new Map();
const ABUSE_LIMITS = { message: 5, submission: 3, resourceSubmission: 3 };
const ABUSE_WINDOW_MS = 60_000;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
const error = (message, status = 400) => json({ error: message }, status);
const trim = value => typeof value === "string" ? value.trim() : "";

async function readJson(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) throw new Error("Request is too large.");
  const text = await request.text();
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) throw new Error("Request is too large.");
  try { return JSON.parse(text); } catch { throw new Error("Request body must be valid JSON."); }
}

function clientKey(request) {
  return request.headers.get("cf-connecting-ip")
    || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    || "unknown";
}

function abuseCheck(request, key, limit) {
  const now = Date.now();
  const bucketKey = `${key}:${clientKey(request)}`;
  const recent = (abuseWindows.get(bucketKey) || []).filter(timestamp => now - timestamp < ABUSE_WINDOW_MS);
  if (recent.length >= limit) {
    abuseWindows.set(bucketKey, recent);
    return false;
  }
  recent.push(now);
  abuseWindows.set(bucketKey, recent);
  if (abuseWindows.size > 2000) {
    for (const [bucket, timestamps] of abuseWindows) {
      if (!timestamps.some(timestamp => now - timestamp < ABUSE_WINDOW_MS)) abuseWindows.delete(bucket);
    }
  }
  return true;
}

function isPublicUrl(url) {
  const hostname = url.hostname.toLowerCase();
  if (["localhost", "0.0.0.0", "127.0.0.1", "::", "::1", "[::]", "[::1]"].includes(hostname)) return false;
  if (hostname.endsWith(".local") || hostname.endsWith(".localhost") || hostname.endsWith(".internal")) return false;
  if (/^(10|127)\./.test(hostname) || /^192\.168\./.test(hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) return false;
  if (/^(169\.254|0)\./.test(hostname)) return false;
  if (/^\[(?:fc|fd|fe[89ab]|::ffff:)/i.test(hostname)) return false;
  return true;
}

function agentReport(submission) {
  const checks = [
    { key: "title", label: "Title provided", passed: submission.title.length >= 8 },
    { key: "authors", label: "Author details provided", passed: submission.authors.length > 0 },
    { key: "identifier", label: "DOI provided", passed: /^10\.\d{4,9}\/\S+$/i.test(submission.doi) },
    { key: "abstract", label: "Description provided", passed: submission.abstract.length >= 80 },
    { key: "source", label: "Secure source URL", passed: submission.source_url.startsWith("https://") }
  ];
  return {
    version: 1,
    purpose: "metadata_completeness_only",
    completeness: Math.round(checks.filter(check => check.passed).length / checks.length * 100),
    checks
  };
}

function cleanSubmission(data) {
  const submission = {
    title: trim(data?.title),
    authors: trim(data?.authors),
    doi: trim(data?.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, ""),
    source_url: trim(data?.source_url),
    abstract: trim(data?.abstract)
  };
  if (submission.title.length < 8 || submission.title.length > 240) throw new Error("Title must be between 8 and 240 characters.");
  if (submission.authors.length > 400 || submission.abstract.length > 6000) throw new Error("Submission fields exceed their allowed length.");
  if (!/^https?:\/\//i.test(submission.source_url) || submission.source_url.length > 2000) throw new Error("A public HTTP or HTTPS source URL is required.");
  try {
    const url = new URL(submission.source_url);
    if (url.protocol !== "https:" || url.username || url.password || !isPublicUrl(url)) throw new Error();
    submission.source_url = url.href;
  } catch { throw new Error("Enter a valid public HTTPS source URL."); }
  if (submission.doi && submission.doi.length > 180) throw new Error("DOI is too long.");
  return submission;
}

function cleanResourceSubmission(data) {
  const submission = {
    title: trim(data?.title),
    source_url: trim(data?.url),
    kind: trim(data?.type).toLowerCase(),
    description: trim(data?.description)
  };
  if (submission.title.length < 4 || submission.title.length > 180) throw new Error("Resource title must be between 4 and 180 characters.");
  if (!RESOURCE_TYPES.has(submission.kind)) throw new Error("Choose a supported resource type.");
  if (submission.description.length > 1000) throw new Error("Resource description is too long.");
  try {
    const url = new URL(submission.source_url);
    if (url.protocol !== "https:" || url.username || url.password || !isPublicUrl(url)) throw new Error();
    submission.source_url = url.href;
  } catch { throw new Error("A valid public HTTPS resource URL is required."); }
  return submission;
}

function resourceAgentReport(submission) {
  const checks = [
    { key: "title", label: "Resource title provided", passed: submission.title.length >= 4 },
    { key: "url", label: "HTTPS link provided", passed: submission.source_url.startsWith("https://") },
    { key: "type", label: "Supported resource type", passed: RESOURCE_TYPES.has(submission.kind) },
    { key: "description", label: "Description provided", passed: submission.description.length >= 30 }
  ];
  return {
    version: 1,
    purpose: "resource_metadata_checks_only",
    note: "Automated checks do not verify licensing, provider identity, or educational quality.",
    completeness: Math.round(checks.filter(check => check.passed).length / checks.length * 100),
    checks
  };
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

function decodeXml(value) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };
  return value.replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos);/gi, (entity, reference) => {
    if (reference[0] !== "#") return named[reference.toLowerCase()] ?? entity;
    const codePoint = reference[1].toLowerCase() === "x"
      ? Number.parseInt(reference.slice(2), 16)
      : Number.parseInt(reference.slice(1), 10);
    return Number.isInteger(codePoint) && codePoint >= 0 && codePoint <= 0x10ffff
      ? String.fromCodePoint(codePoint)
      : entity;
  });
}

function xmlText(xml, tag) {
  const match = xml.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}\\s*>`, "i"));
  return match ? decodeXml(match[1].replace(/<[^>]*>/g, "").trim()) : "";
}

function parseArxivFeed(xml) {
  if (!/<feed\b/.test(xml) || !/<\/feed\s*>/.test(xml)) throw new Error("Invalid arXiv response.");
  const results = [...xml.matchAll(/<entry\b[^>]*>([\s\S]*?)<\/entry\s*>/gi)].map(([, entry]) => {
    const id = xmlText(entry, "id").replace(/^http:/i, "https:");
    if (!/^https:\/\/arxiv\.org\/abs\/[^?#]+$/i.test(id)) return null;
    const url = new URL(id).href;
    const authors = [...entry.matchAll(/<author\b[^>]*>([\s\S]*?)<\/author\s*>/gi)]
      .map(([, author]) => xmlText(author, "name"))
      .filter(Boolean)
      .slice(0, 8)
      .join(", ");
    return {
      id,
      title: xmlText(entry, "title"),
      authors,
      year: xmlText(entry, "published").slice(0, 4),
      abstract: xmlText(entry, "summary"),
      url,
      is_oa: true
    };
  }).filter(item => item?.title);
  return { results };
}

async function searchArxiv(query) {
  const endpoint = new URL("https://export.arxiv.org/api/query");
  endpoint.searchParams.set("search_query", `all:${query}`);
  endpoint.searchParams.set("start", "0");
  endpoint.searchParams.set("max_results", "15");
  const response = await fetch(endpoint, { headers: { Accept: "application/atom+xml" } });
  if (!response.ok) return error("arXiv search is temporarily unavailable.", 502);
  const xml = await response.text();
  if (new TextEncoder().encode(xml).byteLength > 1_000_000) return error("arXiv response is too large.", 502);
  try {
    return json(parseArxivFeed(xml));
  } catch (cause) {
    console.error("Could not parse arXiv search response.", cause);
    return error("arXiv returned an invalid response.", 502);
  }
}

function isModerator(request, env) {
  const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  return safeEqual(token, env.ADMIN_TOKEN);
}

async function runAgentCycle(env, options = {}) {
  const started = Date.now();
  const topics = ["chemistry", "physics", "mathematics", "biology", "medicine", "astronomy", "computer science", "engineering"];
  const topic = topics[Math.floor(Date.now() / 21_600_000) % topics.length];
  const report = {
    topic,
    discovered: 0,
    pending: 0,
    promoted: 0,
    institutionsAdded: 0,
    failures: [],
    discoveryChecked: false
  };

  const now = new Date();
  const scheduledDiscoveryDue = now.getUTCMinutes() === 0 && now.getUTCHours() % 6 === 0;
  if (!options.scheduled || scheduledDiscoveryDue) {
    report.discoveryChecked = true;
    try {
    const url = `https://api.openalex.org/authors?search=${encodeURIComponent(topic)}&per-page=5&sort=cited_by_count:desc&mailto=rslnft6@gmail.com`;
    const response = await fetch(url, {
      headers: { "user-agent": "LEARN-FREE/1.0 (mailto:rslnft6@gmail.com)" }
    });
    if (!response.ok) throw new Error(`OpenAlex returned ${response.status}`);
    const data = await response.json();
    for (const author of data.results || []) {
      const name = trim(author.display_name);
      if (!name) continue;
      const sourceId = String(author.id || "").split("/").pop();
      if (!sourceId) continue;
      const id = `oa-${sourceId}`;
      const exists = await env.DB.prepare(
        "SELECT id FROM scholars WHERE id = ? OR name = ? UNION ALL SELECT id FROM scout_candidates WHERE id = ?"
      ).bind(id, name, id).first();
      if (exists) continue;
      await env.DB.prepare(
        "INSERT OR IGNORE INTO scout_candidates (id, source, source_id, name, field, works_count, citations_count, raw_json) VALUES (?, 'openalex', ?, ?, ?, ?, ?, ?)"
      ).bind(id, author.id || "", name, topic, author.works_count || 0, author.cited_by_count || 0, JSON.stringify(author)).run();
      report.discovered++;
    }

    const institutionUrl = `https://api.openalex.org/institutions?filter=type:education&per-page=10&sort=works_count:desc&mailto=rslnft6@gmail.com`;
    const institutionResponse = await fetch(institutionUrl, {
      headers: { "user-agent": "LEARN-FREE/1.0 (mailto:rslnft6@gmail.com)" }
    });
    if (!institutionResponse.ok) throw new Error(`OpenAlex institutions returned ${institutionResponse.status}`);
    const institutionData = await institutionResponse.json();
    for (const institution of institutionData.results || []) {
      const name = trim(institution.display_name);
      if (!name) continue;
      const sourceId = String(institution.id || "").split("/").pop();
      if (!sourceId) continue;
      const id = `inst-oa-${sourceId}`;
      const result = await env.DB.prepare(
        "INSERT OR IGNORE INTO universities (id, name, country, city, website, openalex_id, description) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).bind(
        id,
        name,
        institution.country_code || "",
        institution.city || "",
        institution.homepage_url || "",
        institution.id || "",
        "Source index: OpenAlex education institution record."
      ).run();
      if (result.meta?.changes) report.institutionsAdded++;
    }
    } catch (cause) {
      report.failures.push(String(cause?.message || cause).slice(0, 160));
    }
  }

  if (!options.scheduled || new Date().getUTCMinutes() % 6 === 0) {
    const candidates = await env.DB.prepare(
      "SELECT * FROM scout_candidates WHERE status = 'pending' AND citations_count >= 500 ORDER BY citations_count DESC LIMIT 25"
    ).all();
    for (const candidate of candidates.results || []) {
      let raw = {};
      try { raw = JSON.parse(candidate.raw_json || "{}"); } catch {}
      const institution = (raw.last_known_institutions || [])[0];
      const result = await env.DB.prepare(
        "INSERT OR IGNORE INTO scholars (id, name, name_ar, field, country, works_count, citations_count, openalex_id, source, featured) VALUES (?, ?, '', ?, ?, ?, ?, ?, 'openalex', 0)"
      ).bind(
        candidate.id,
        candidate.name,
        candidate.field || "",
        institution?.country_code || "",
        candidate.works_count || 0,
        candidate.citations_count || 0,
        candidate.source_id || ""
      ).run();
      if (result.meta?.changes) {
        await env.DB.prepare("UPDATE scout_candidates SET status = 'promoted' WHERE id = ?").bind(candidate.id).run();
        report.promoted++;
      }
    }
  }

  const pending = await env.DB.prepare(
    "SELECT count(*) AS count FROM scout_candidates WHERE status = 'pending'"
  ).first();
  report.pending = pending?.count || 0;
  const runId = crypto.randomUUID();
  await env.DB.prepare(
    "INSERT INTO agent_runs (id, agent, target_type, target_id, status, verdict, detail_json, duration_ms) VALUES (?, 'discovery', 'platform', 'learnfree', 'ok', 'source_confirmed_catalog', ?, ?)"
  ).bind(runId, JSON.stringify(report), Date.now() - started).run();
  return { id: runId, ...report };
}

function learningPlan(goal, level) {
  const text = goal.toLocaleLowerCase();
  let route = {
    title: "العلوم والمهارات الأساسية",
    steps: [
      ["تعريف الهدف وتحديد نقطة البداية", "https://www.khanacademy.org/"],
      ["بناء الأساسيات بالممارسة", "https://openstax.org/"],
      ["مشاريع ومختبرات تطبيقية", "https://ocw.mit.edu/"],
      ["تحقق موثّق وإكمال المسار", "https://www.open.edu/openlearn/"]
    ]
  };
  if (/(excel|إكسل|spreadsheet|جدول)/.test(text)) {
    route = { title: "مسار Excel والمهارات الرقمية", steps: [
      ["أساسيات الخلايا والجداول", "https://edu.gcfglobal.org/en/excel/"],
      ["الدوال والتصفية والرسوم", "https://www.microsoft.com/en-us/microsoft-365/learn"],
      ["مشروع تحليلي وتدريب عملي", "https://www.freecodecamp.org/learn/data-analysis-with-python/"],
      ["مراجعة الحلول والموضوعات المتقدمة", "https://skillsforall.com/"]
    ] };
  } else if (/(business|أعمال|إدارة|ريادة|قيادة|تجارة)/.test(text)) {
    route = { title: "مسار تأسيس الأعمال والإدارة", steps: [
      ["المحاسبة والاقتصاد الأساسي", "https://www.saylor.org/academies/business/"],
      ["الإدارة والتخطيط والقيادة", "https://ocw.mit.edu/search/?q=management"],
      ["دراسة حالة وتسعير وتنفيذ", "https://www.open.edu/openlearn/money-business"],
      ["خطة عمل مشروحة ومراجعة بشرية", "https://www.khanacademy.org/college-careers-more"]
    ] };
  } else if (/(english|إنجليزي|انجليزي|لغة)/.test(text)) {
    route = { title: "مسار تعلم الإنجليزية", steps: [
      ["اختبار المستوى والمفردات الأساسية", "https://www.bbc.co.uk/learningenglish"],
      ["قواعد واستماع وتحدث", "https://www.open.edu/openlearn/languages"],
      ["قراءة علمية وتدوين المعرفة", "https://www.khanacademy.org/"],
      ["محادثة ومشروع مكتوب خفيف", "https://www.bbc.co.uk/learningenglish"]
    ] };
  } else if (/(science|علوم|physics|فيزياء|math|رياضيات|biology|biology|أحياء|chemistry|كيمياء|data|بيانات|برمج|coding|computer)/.test(text)) {
    route = { title: "مسار العلوم والمهارات التقنية", steps: [
      ["تأسيس المفاهيم بمادة مفتوحة", "https://openstax.org/"],
      ["دورة منظمة وتطبيقات قصيرة", "https://ocw.mit.edu/"],
      ["مختبر أو مشروع عملي", "https://www.khanacademy.org/"],
      ["التحقق بالمصادر والمراجع العلمية", "https://openalex.org/"]
    ] };
  }
  return {
    goal,
    level,
    title: route.title,
    note: "اقتراح آلي لا يتضمن تشخيصًا أو اعتمادًا مهنيًا. الروابط إلى مصادرها الأصلية ويجب التحقق من شروط الوصول والحقوق.",
    steps: route.steps.map(([title, url], index) => ({
      order: index + 1,
      title,
      sourceUrl: url,
      status: "available"
    }))
  };
}

async function handleApi(request, env, url) {
  if (url.pathname === "/api/search/arxiv") {
    if (request.method !== "GET") return error("Method not allowed.", 405);
    const query = trim(url.searchParams.get("q"));
    if (!query || query.length > 160) return error("Search query must be between 1 and 160 characters.");
    return searchArxiv(query);
  }
  if (!env.DB) return error("Database is not configured. Apply the D1 migration and bind DATABASE.", 503);
  const origin = request.headers.get("origin");
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && origin && origin !== url.origin) {
    return error("Cross-origin writes are not allowed.", 403);
  }
  if (request.method === "GET" && url.pathname === "/api/health") {
    await env.DB.prepare("SELECT 1 AS ok").first();
    return json({ ok: true, service: "learnfree-api", database: "connected" });
  }
  if (url.pathname === "/api/learning/plan" && request.method === "POST") {
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    const goal = trim(data?.goal);
    const level = trim(data?.level).toLowerCase();
    if (goal.length < 3 || goal.length > 160) return error("Describe your goal in 3–160 characters.");
    if (!["beginner", "intermediate", "advanced"].includes(level)) return error("Choose a valid learning level.");
    if (abuseCheck(request, "learning-plan", 10)) return json(learningPlan(goal, level));
    return error("Too many plan requests. Please wait before trying again.", 429);
  }
  if (url.pathname === "/api/agents/marketing" && request.method === "GET") {
    const [sourceCount, scholarCount, institutionCount, recentRuns] = await Promise.all([
      env.DB.prepare("SELECT count(*) AS count FROM sources").first(),
      env.DB.prepare("SELECT count(*) AS count FROM scholars").first(),
      env.DB.prepare("SELECT count(*) AS count FROM universities").first(),
      env.DB.prepare("SELECT id, status, verdict, created_at FROM agent_runs ORDER BY created_at DESC LIMIT 10").all()
    ]);
    return json({
      role: "marketing-coordinator",
      mode: "guided",
      headline: "LEARN FREE — بوابة المعرفة والمصادر العلمية المجانية",
      channels: ["organic-search", "open-source-community", "learning-communities"],
      sourceCounts: {
        sources: sourceCount?.count || 0,
        scholars: scholarCount?.count || 0,
        institutions: institutionCount?.count || 0
      },
      actions: [
        "Keep OpenGraph and search metadata in sync.",
        "Publish source-attributed highlights only.",
        "Invite universities and libraries to verify their official catalog links.",
        "Do not claim endorsements or certifications."
      ],
      recentRuns: recentRuns.results || []
    });
  }
  if (url.pathname === "/api/agents/highlights" && request.method === "GET") {
    const [scholars, institutions, sources] = await Promise.all([
      env.DB.prepare("SELECT id, name, name_ar, field, country, works_count, citations_count, openalex_id FROM scholars ORDER BY CASE WHEN featured = 1 THEN 0 ELSE 1 END, citations_count DESC, works_count DESC LIMIT 30").all(),
      env.DB.prepare("SELECT id, name, name_ar, country, city, website, openalex_id FROM universities ORDER BY updated_at DESC LIMIT 20").all(),
      env.DB.prepare("SELECT id, name, name_ar, url, kind, description, description_ar FROM sources ORDER BY kind, name LIMIT 100").all()
    ]);
    return json({
      updatedAt: new Date().toISOString(),
      scholars: scholars.results || [],
      institutions: institutions.results || [],
      sources: sources.results || []
    });
  }
  if (url.pathname === "/api/admin/agents/status" && request.method === "GET") {
    if (!isModerator(request, env)) return error("Moderator authorization required.", 401);
    const [lastRun, pending, rooms] = await Promise.all([
      env.DB.prepare("SELECT id, agent, status, verdict, detail_json, duration_ms, created_at FROM agent_runs ORDER BY created_at DESC LIMIT 1").first(),
      env.DB.prepare("SELECT count(*) AS count FROM scout_candidates WHERE status = 'pending'").first(),
      env.DB.prepare("SELECT count(*) AS count FROM rooms").first()
    ]);
    return json({
      lastRun: lastRun || null,
      pendingCandidates: pending?.count || 0,
      rooms: rooms?.count || 0
    });
  }
  if (url.pathname === "/api/admin/agents/run" && request.method === "POST") {
    if (!isModerator(request, env)) return error("Moderator authorization required.", 401);
    return json(await runAgentCycle(env));
  }
  if (request.method === "GET" && url.pathname === "/api/rooms") {
    const { results } = await env.DB.prepare(
      "SELECT r.id, r.title, r.description, r.created_at, COUNT(m.id) AS message_count FROM rooms r LEFT JOIN messages m ON m.room_id = r.id GROUP BY r.id ORDER BY r.title LIMIT 100"
    ).all();
    return json({ rooms: results || [] });
  }

  const roomMatch = url.pathname.match(/^\/api\/rooms\/([^/]+)\/messages$/);
  if (roomMatch) {
    const roomId = decodeURIComponent(roomMatch[1]);
    if (!ROOM_ID.test(roomId)) return error("Invalid room.");
    if (request.method === "GET") {
      const after = Math.max(0, Number(url.searchParams.get("after")) || 0);
      const room = await env.DB.prepare("SELECT id FROM rooms WHERE id = ?").bind(roomId).first();
      if (!room) return error("Room not found.", 404);
      const { results } = await env.DB.prepare(
        "SELECT id, room_id, author, body, created_at FROM messages WHERE room_id = ? AND id > ? ORDER BY id ASC LIMIT 100"
      ).bind(roomId, after).all();
      return json({ messages: results || [] });
    }
    if (request.method === "POST") {
      let data;
      try { data = await readJson(request); } catch (cause) { return error(cause.message); }
      if (!abuseCheck(request, "message", ABUSE_LIMITS.message)) return error("Too many messages. Please wait before sending another.", 429);
      const author = trim(data.author), body = trim(data.body);
      if (author.length < 1 || author.length > 48 || body.length < 1 || body.length > 2000) {
        return error("Display name (1–48 chars) and message (1–2000 chars) are required.");
      }
      const room = await env.DB.prepare("SELECT id FROM rooms WHERE id = ?").bind(roomId).first();
      if (!room) return error("Room not found.", 404);
      const result = await env.DB.prepare(
        "INSERT INTO messages (room_id, author, body) VALUES (?, ?, ?)"
      ).bind(roomId, author, body).run();
      const message = await env.DB.prepare(
        "SELECT id, room_id, author, body, created_at FROM messages WHERE id = ?"
      ).bind(result.meta.last_row_id).first();
      return json({ message }, 201);
    }
  }

  if (request.method === "POST" && url.pathname === "/api/submissions") {
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    if (!abuseCheck(request, "submission", ABUSE_LIMITS.submission)) return error("Too many submissions. Please wait before trying again.", 429);
    let submission;
    try { submission = cleanSubmission(data); } catch (cause) { return error(cause.message); }
    if (submission.doi) {
      const duplicate = await env.DB.prepare("SELECT id FROM submissions WHERE lower(doi) = lower(?) AND status != 'rejected'").bind(submission.doi).first();
      if (duplicate) return error("A submission with this DOI is already in the review workflow.", 409);
    }
    const id = crypto.randomUUID();
    const report = agentReport(submission);
    await env.DB.prepare(
      "INSERT INTO submissions (id, title, authors, doi, source_url, abstract, agent_report_json) VALUES (?, ?, ?, ?, ?, ?, ?)"
    ).bind(id, submission.title, submission.authors, submission.doi || null, submission.source_url, submission.abstract, JSON.stringify(report)).run();
    return json({ submission: { id, status: "pending", agent_report: report } }, 201);
  }

  if (request.method === "POST" && url.pathname === "/api/resource-submissions") {
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    if (!abuseCheck(request, "resourceSubmission", ABUSE_LIMITS.resourceSubmission)) return error("Too many submissions. Please wait before trying again.", 429);
    let submission;
    try { submission = cleanResourceSubmission(data); } catch (cause) { return error(cause.message); }
    const duplicate = await env.DB.prepare(
      "SELECT id FROM resource_submissions WHERE lower(source_url) = lower(?) AND status != 'rejected'"
    ).bind(submission.source_url).first();
    if (duplicate) return error("This resource is already awaiting review or has been approved.", 409);
    const id = crypto.randomUUID();
    const report = resourceAgentReport(submission);
    await env.DB.prepare(
      "INSERT INTO resource_submissions (id, title, source_url, kind, description, agent_report_json) VALUES (?, ?, ?, ?, ?, ?)"
    ).bind(id, submission.title, submission.source_url, submission.kind, submission.description, JSON.stringify(report)).run();
    return json({ submission: { id, status: "pending", agent_report: report } }, 201);
  }

  const submissionStatus = url.pathname.match(/^\/api\/submissions\/([a-f0-9-]+)\/status$/i);
  if (request.method === "GET" && submissionStatus) {
    const id = submissionStatus[1];
    if (!TRACKING_ID.test(id)) return error("Invalid tracking reference.", 404);
    const item = await env.DB.prepare(
      "SELECT status, reviewer_name, reviewer_note, rejection_reason, submitted_at, reviewed_at FROM submissions WHERE id = ?"
    ).bind(id).first();
    if (!item) return error("Submission not found.", 404);
    return json({
      status: item.status,
      submitted_at: item.submitted_at,
      reviewed_at: item.reviewed_at,
      reviewer_name: item.status === "pending" ? null : item.reviewer_name,
      rejection_reason: item.status === "rejected" ? item.rejection_reason : null,
      reviewer_note: item.status === "rejected" ? null : item.reviewer_note
    });
  }

  const resourceStatus = url.pathname.match(/^\/api\/resource-submissions\/([a-f0-9-]+)\/status$/i);
  if (request.method === "GET" && resourceStatus) {
    const id = resourceStatus[1];
    if (!TRACKING_ID.test(id)) return error("Invalid tracking reference.", 404);
    const item = await env.DB.prepare(
      "SELECT status, reviewer_name, reviewer_note, rejection_reason, submitted_at, reviewed_at FROM resource_submissions WHERE id = ?"
    ).bind(id).first();
    if (!item) return error("Submission not found.", 404);
    return json({
      status: item.status,
      submitted_at: item.submitted_at,
      reviewed_at: item.reviewed_at,
      reviewer_name: item.status === "pending" ? null : item.reviewer_name,
      rejection_reason: item.status === "rejected" ? item.rejection_reason : null,
      reviewer_note: item.status === "rejected" ? null : item.reviewer_note
    });
  }

  if (request.method === "GET" && url.pathname === "/api/resources") {
    const query = trim(url.searchParams.get("q")).slice(0, 160);
    const { results } = await env.DB.prepare(
      "SELECT title, source_url, kind, description, reviewed_at FROM resource_submissions WHERE status = 'approved' AND free_access_confirmed = 1 AND (title LIKE ? OR description LIKE ?) ORDER BY reviewed_at DESC LIMIT 100"
    ).bind(`%${query}%`, `%${query}%`).all();
    return json({ resources: results || [] });
  }

  if (request.method === "GET" && url.pathname === "/api/library") {
    const query = trim(url.searchParams.get("q")).slice(0, 160);
    const { results } = await env.DB.prepare(
      "SELECT id, title, authors, doi, source_url, abstract, reviewed_at FROM submissions WHERE status = 'approved' AND free_access_confirmed = 1 AND (title LIKE ? OR authors LIKE ? OR abstract LIKE ?) ORDER BY reviewed_at DESC LIMIT 20"
    ).bind(`%${query}%`, `%${query}%`, `%${query}%`).all();
    return json({ results: results || [] });
  }

  if (url.pathname.startsWith("/api/admin/")) {
    if (!env.ADMIN_TOKEN) return error("Moderator access is not configured.", 503);
    if (!isModerator(request, env)) return error("Moderator authorization required.", 401);
    if (request.method === "POST" && url.pathname === "/api/admin/rooms") {
      let data;
      try { data = await readJson(request); } catch (cause) { return error(cause.message); }
      const id = trim(data.id), title = trim(data.title), description = trim(data.description);
      if (!ROOM_ID.test(id) || title.length < 3 || title.length > 100 || description.length < 5 || description.length > 240) {
        return error("Provide a valid room ID, title (3–100 chars), and description (5–240 chars).");
      }
      const exists = await env.DB.prepare("SELECT id FROM rooms WHERE id = ? OR title = ?").bind(id, title).first();
      if (exists) return error("A room with this ID or title already exists.", 409);
      await env.DB.prepare("INSERT INTO rooms (id, title, description) VALUES (?, ?, ?)").bind(id, title, description).run();
      return json({ room: { id, title, description } }, 201);
    }
    if (request.method === "GET" && url.pathname === "/api/admin/submissions") {
      const { results } = await env.DB.prepare(
        "SELECT id, title, authors, doi, source_url, abstract, agent_report_json, submitted_at FROM submissions WHERE status = 'pending' ORDER BY submitted_at ASC LIMIT 100"
      ).all();
      return json({ submissions: (results || []).map(item => ({ ...item, agent_report: JSON.parse(item.agent_report_json) })) });
    }
    if (request.method === "GET" && url.pathname === "/api/admin/resource-submissions") {
      const { results } = await env.DB.prepare(
        "SELECT id, title, source_url, kind, description, agent_report_json, submitted_at FROM resource_submissions WHERE status = 'pending' ORDER BY submitted_at ASC LIMIT 100"
      ).all();
      return json({ submissions: (results || []).map(item => ({ ...item, agent_report: JSON.parse(item.agent_report_json) })) });
    }
    if (request.method === "GET" && url.pathname === "/api/admin/review-audit") {
      const { results } = await env.DB.prepare(
        "SELECT id, submission_type, submission_id, decision, reviewer_name, reviewer_note, free_access_confirmed, reviewed_at FROM review_audit ORDER BY reviewed_at DESC, id DESC LIMIT 100"
      ).all();
      return json({ audit: results || [] });
    }
    const deleteMessage = url.pathname.match(/^\/api\/admin\/rooms\/([a-z0-9-]+)\/messages\/(\d+)$/i);
    if (request.method === "DELETE" && deleteMessage) {
      const result = await env.DB.prepare("DELETE FROM messages WHERE room_id = ? AND id = ?")
        .bind(deleteMessage[1], Number(deleteMessage[2])).run();
      if (!result.meta.changes) return error("Message not found.", 404);
      return json({ deleted: true });
    }
    const reviewMatch = url.pathname.match(/^\/api\/admin\/submissions\/([a-f0-9-]+)\/review$/i);
    if (request.method === "POST" && reviewMatch) {
      let data;
      try { data = await readJson(request); } catch (cause) { return error(cause.message); }
      const decision = data.decision;
      if (!["approved", "rejected"].includes(decision)) return error("Decision must be approved or rejected.");
      const reviewerName = trim(data.reviewer_name).slice(0, 100);
      if (reviewerName.length < 2) return error("Reviewer name is required.");
      if (decision === "approved" && data.free_access_confirmed !== true) {
        return error("Confirm that the research record links to freely accessible material before approval.");
      }
      const freeAccessConfirmed = decision === "approved" ? 1 : 0;
      const reviewerNote = trim(data.note).slice(0, 1000);
      const rejectionReason = decision === "rejected" ? trim(data.rejection_reason).slice(0, 1000) : "";
      if (decision === "rejected" && rejectionReason.length < 3) return error("A rejection reason is required.");
      const result = await env.DB.prepare(
        "UPDATE submissions SET status = ?, reviewer_name = ?, reviewer_note = ?, rejection_reason = ?, free_access_confirmed = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'"
      ).bind(decision, reviewerName, reviewerNote, rejectionReason, freeAccessConfirmed, reviewMatch[1]).run();
      if (!result.meta.changes) return error("Pending submission not found.", 404);
      await env.DB.prepare(
        "INSERT INTO review_audit (submission_type, submission_id, decision, reviewer_name, reviewer_note, free_access_confirmed) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind("research", reviewMatch[1], decision, reviewerName, reviewerNote || rejectionReason, freeAccessConfirmed).run();
      return json({ id: reviewMatch[1], status: decision });
    }
    const resourceReviewMatch = url.pathname.match(/^\/api\/admin\/resource-submissions\/([a-f0-9-]+)\/review$/i);
    if (request.method === "POST" && resourceReviewMatch) {
      let data;
      try { data = await readJson(request); } catch (cause) { return error(cause.message); }
      const decision = data.decision;
      if (!["approved", "rejected"].includes(decision)) return error("Decision must be approved or rejected.");
      const reviewerName = trim(data.reviewer_name).slice(0, 100);
      if (reviewerName.length < 2) return error("Reviewer name is required.");
      if (decision === "approved" && data.free_access_confirmed !== true) {
        return error("Confirm that the resource is freely accessible and lawfully linked before approval.");
      }
      const freeAccessConfirmed = decision === "approved" ? 1 : 0;
      const reviewerNote = trim(data.note).slice(0, 1000);
      const rejectionReason = decision === "rejected" ? trim(data.rejection_reason).slice(0, 1000) : "";
      if (decision === "rejected" && rejectionReason.length < 3) return error("A rejection reason is required.");
      const result = await env.DB.prepare(
        "UPDATE resource_submissions SET status = ?, reviewer_name = ?, reviewer_note = ?, rejection_reason = ?, free_access_confirmed = ?, reviewed_at = CURRENT_TIMESTAMP WHERE id = ? AND status = 'pending'"
      ).bind(decision, reviewerName, reviewerNote, rejectionReason, freeAccessConfirmed, resourceReviewMatch[1]).run();
      if (!result.meta.changes) return error("Pending resource proposal not found.", 404);
      await env.DB.prepare(
        "INSERT INTO review_audit (submission_type, submission_id, decision, reviewer_name, reviewer_note, free_access_confirmed) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind("resource", resourceReviewMatch[1], decision, reviewerName, reviewerNote || rejectionReason, freeAccessConfirmed).run();
      return json({ id: resourceReviewMatch[1], status: decision });
    }
  }
  return error("API route not found.", 404);
}

const STATIC_PATHS = new Set([
  "/", "/index.html", "/app.js", "/community.js", "/styles.css",
  "/manifest.webmanifest", "/learnfree-icon.svg", "/service-worker.js",
  "/robots.txt", "/sitemap.xml"
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (url.pathname.startsWith("/api/")) return await handleApi(request, env, url);
      if (request.method === "GET" && (STATIC_PATHS.has(url.pathname) || url.pathname.startsWith("/dist/")) && env.ASSETS) {
        const response = await env.ASSETS.fetch(request);
        const headers = new Headers(response.headers);
        headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
        headers.set("x-content-type-options", "nosniff");
        headers.set("referrer-policy", "strict-origin-when-cross-origin");
        headers.set("x-frame-options", "DENY");
        headers.set("permissions-policy", "camera=(), microphone=(), geolocation=()");
        return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
      }
      return error("Not found.", 404);
    } catch (cause) {
      console.error("LEARN FREE API request failed.", cause);
      return error("Service temporarily unavailable.", 500);
    }
  },
  async scheduled(_event, env, ctx) {
    ctx.waitUntil(runAgentCycle(env, { scheduled: true }).catch(cause => {
      console.error("LEARN FREE scheduled discovery failed.", cause);
    }));
  }
};

export { agentReport, cleanResourceSubmission, cleanSubmission, resourceAgentReport, runAgentCycle };
