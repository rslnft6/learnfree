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

async function sha256Text(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
}

function memberToken(request) {
  return request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() || "";
}

async function requireMember(request, env) {
  const token = memberToken(request);
  if (!/^[a-f0-9]{64}$/i.test(token)) return null;
  const sessionId = await sha256Text(token);
  const session = await env.DB.prepare(
    "SELECT s.member_id, p.display_name, p.language, p.goal, p.level FROM member_sessions s JOIN member_profiles p ON p.id = s.member_id WHERE s.id = ? AND s.expires_at > datetime('now')"
  ).bind(sessionId).first();
  return session || null;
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

async function syncUnifiedSource(env, source) {
  const started = Date.now();
  const runId = crypto.randomUUID();
  let seen = 0;
  let added = 0;
  let updated = 0;
  let cursor = "";
  let failure = "";
  try {
    let records = [];
    if (source === "Crossref") {
      const endpoint = new URL("https://api.crossref.org/works");
      endpoint.searchParams.set("query", "open science");
      endpoint.searchParams.set("rows", "20");
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`Crossref returned ${response.status}`);
      const data = await response.json();
      records = (data.message?.items || []).map(work => ({
        id: `crossref-${trim(work.DOI)}`,
        source_id: trim(work.DOI),
        doi: trim(work.DOI).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, ""),
        title: trim(Array.isArray(work.title) ? work.title[0] : work.title),
        authors: (work.author || []).map(item => trim([item.given, item.family].filter(Boolean).join(" "))).filter(Boolean).join(", "),
        year: Number(work.published?.["date-parts"]?.[0]?.[0] || 0) || null,
        source_url: trim(work.URL) || (work.DOI ? `https://doi.org/${trim(work.DOI)}` : ""),
        open_access: 0,
        is_free: 0,
        citations_count: Number(work["is-referenced-by-count"] || 0)
      }));
    } else if (source === "Zenodo") {
      const endpoint = new URL("https://zenodo.org/api/records");
      endpoint.searchParams.set("q", "open science");
      endpoint.searchParams.set("size", "20");
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`Zenodo returned ${response.status}`);
      const data = await response.json();
      records = (data.hits?.hits || []).map(work => ({
        id: `zenodo-${trim(work.id)}`,
        source_id: trim(work.id),
        doi: trim(work.metadata?.doi),
        title: trim(work.metadata?.title),
        authors: (work.metadata?.creators || []).map(item => trim(item.name)).filter(Boolean).join(", "),
        year: Number(String(work.metadata?.publication_date || "").slice(0, 4)) || null,
        source_url: trim(work.links?.html) || `https://zenodo.org/records/${trim(work.id)}`,
        open_access: 1,
        is_free: 1,
        citations_count: 0
      }));
    } else if (source === "DataCite") {
      const endpoint = new URL("https://api.datacite.org/dois");
      endpoint.searchParams.set("query", "open science");
      endpoint.searchParams.set("page[size]", "20");
      const response = await fetch(endpoint);
      if (!response.ok) throw new Error(`DataCite returned ${response.status}`);
      const data = await response.json();
      records = (data.data || []).map(work => ({
        id: `datacite-${trim(work.id)}`,
        source_id: trim(work.id),
        doi: trim(work.attributes?.doi),
        title: trim(work.attributes?.titles?.[0]?.title),
        authors: (work.attributes?.creators || []).map(item => trim(item.name)).filter(Boolean).join(", "),
        year: Number(work.attributes?.publicationYear || 0) || null,
        source_url: trim(work.attributes?.url) || "",
        open_access: 1,
        is_free: 1,
        citations_count: Number(work.attributes?.citationCount || 0)
      }));
    } else {
      throw new Error(`Unsupported catalog source: ${source}`);
    }
    seen = records.length;
    for (const record of records) {
      if (!record.title || !record.source_url) continue;
      const result = await env.DB.prepare(
        "INSERT INTO unified_records (id, source, source_id, doi, title, authors, year, record_type, source_url, is_free, open_access, citations_count, status, raw_json, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'research', ?, ?, ?, ?, 'pending', '{}', datetime('now')) ON CONFLICT(id) DO UPDATE SET source_id=excluded.source_id, doi=excluded.doi, title=excluded.title, authors=excluded.authors, year=excluded.year, source_url=excluded.source_url, is_free=excluded.is_free, open_access=excluded.open_access, citations_count=excluded.citations_count, updated_at=datetime('now')"
      ).bind(record.id, source, record.source_id, record.doi || null, record.title, record.authors, record.year, record.source_url, record.is_free, record.open_access, record.citations_count).run();
      if (result.meta?.changes) {
        if (result.meta?.last_row_id) added++;
        else updated++;
      }
    }
  } catch (cause) {
    failure = String(cause?.message || cause).slice(0, 300);
  }
  await env.DB.prepare(
    "INSERT INTO source_sync_runs (id, source, status, records_seen, records_added, records_updated, cursor, error, duration_ms, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))"
  ).bind(runId, source, failure ? "failed" : "ok", seen, added, updated, cursor, failure, Date.now() - started).run();
  return { source, status: failure ? "failed" : "ok", seen, added, updated, error: failure };
}

async function runAgentCycle(env, options = {}) {
  const started = Date.now();
  const topics = ["chemistry", "physics", "mathematics", "biology", "medicine", "astronomy", "computer science", "engineering"];
  const countryCodes = ["US","GB","DE","FR","IT","ES","TR","EG","SA","AE","IQ","MA","DZ","TN","NG","GH","ZA","KE","UG","TZ","JP","CN","IN","PK","ID","MY","SG","AU","BR","MX","CA","SE","NL","CH","RU","UA","IR","JO","LB","SY","YE","SD","OM","QA","KW","BH","DZ"];
  const topic = topics[Math.floor(Date.now() / 21_600_000) % topics.length];
  const countryCode = countryCodes[Math.floor(Date.now() / 3_600_000) % countryCodes.length];
  const report = {
    topic,
    countryCode,
    discovered: 0,
    pending: 0,
    promoted: 0,
    institutionsAdded: 0,
    worksAdded: 0,
    worksApproved: 0,
    worksPending: 0,
    failures: [],
    discoveryChecked: false
  };

  const now = new Date();
  const scheduledDiscoveryDue = now.getUTCMinutes() === 0;
  if (!options.scheduled || scheduledDiscoveryDue) {
    report.discoveryChecked = true;
    try {
    const url = `https://api.openalex.org/authors?search=${encodeURIComponent(topic)}&per-page=100&sort=cited_by_count:desc&mailto=rslnft6@gmail.com`;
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

    const institutionUrl = `https://api.openalex.org/institutions?filter=type:education,country_code:${countryCode}&per-page=100&sort=works_count:desc&mailto=rslnft6@gmail.com`;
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
      if (result.meta?.changes) {
        report.institutionsAdded++;
        const officialUrl = trim(institution.homepage_url);
        if (/^https?:\/\//i.test(officialUrl)) {
          await env.DB.prepare(
            "INSERT OR IGNORE INTO university_catalog_links (university_id, url, label, kind, source, verified) VALUES (?, ?, 'Official university catalog and homepage', 'catalog', 'openalex-homepage', 0)"
          ).bind(id, officialUrl).run();
        }
      }
    }
    } catch (cause) {
      report.failures.push(String(cause?.message || cause).slice(0, 160));
    }
  }

  if (!options.scheduled || new Date().getUTCMinutes() % 6 === 0) {
    const candidates = await env.DB.prepare(
      "SELECT * FROM scout_candidates WHERE status = 'pending' AND citations_count >= 100 ORDER BY citations_count DESC LIMIT 100"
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

      if (candidate.source_id) {
        try {
          const worksUrl = new URL("https://api.openalex.org/works");
          worksUrl.searchParams.set("filter", `author.id:${candidate.source_id}`);
          worksUrl.searchParams.set("per-page", "50");
          worksUrl.searchParams.set("sort", "cited_by_count:desc");
          worksUrl.searchParams.set("select", "id,title,doi,publication_year,type,primary_location,cited_by_count,open_access");
          worksUrl.searchParams.set("mailto", "rslnft6@gmail.com");
          const worksResponse = await fetch(worksUrl, {
            headers: { "user-agent": "LEARN-FREE/1.0 (mailto:rslnft6@gmail.com)" }
          });
          if (!worksResponse.ok) throw new Error(`OpenAlex works returned ${worksResponse.status}`);
          const worksData = await worksResponse.json();
          for (const work of worksData.results || []) {
            const title = trim(work.title);
            const openalexId = trim(work.id);
            const doi = trim(work.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
            const landingUrl = trim(work.primary_location?.landing_page_url);
            const oaUrl = trim(work.open_access?.oa_url);
            const sourceUrl = landingUrl || oaUrl || (doi ? `https://doi.org/${doi}` : "");
            if (!title || title.length < 8 || !openalexId) continue;
            const workId = `work-${String(openalexId).split("/").pop()}`;
            const workResult = await env.DB.prepare(
              "INSERT OR IGNORE INTO catalog_works (id, scholar_id, openalex_id, title, doi, source_url, publication_year, work_type, venue, citations_count, is_oa, status, source, raw_json, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'openalex', ?, NULL)"
            ).bind(
              workId,
              candidate.id,
              openalexId,
              title,
              doi || null,
              sourceUrl || null,
              Number(work.publication_year || 0) || null,
              trim(work.type) || "research",
              trim(work.primary_location?.source?.display_name),
              Number(work.cited_by_count || 0),
              work.open_access?.is_oa ? 1 : 0,
              JSON.stringify(work)
            ).run();
            if (workResult.meta?.changes) {
              report.worksAdded++;
              report.worksPending++;
            }
          }
        } catch (cause) {
          report.failures.push(String(cause?.message || cause).slice(0, 160));
        }
      }
    }
  }

  if (!options.scheduled || new Date().getUTCMinutes() % 6 === 0) {
    const scholars = await env.DB.prepare(
      "SELECT id, openalex_id FROM scholars WHERE openalex_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM catalog_works w WHERE w.scholar_id = scholars.id) ORDER BY citations_count DESC, works_count DESC LIMIT 5"
    ).all();
    for (const scholar of scholars.results || []) {
      try {
        const worksUrl = new URL("https://api.openalex.org/works");
        worksUrl.searchParams.set("filter", `author.id:${scholar.openalex_id}`);
        worksUrl.searchParams.set("per-page", "10");
        worksUrl.searchParams.set("sort", "cited_by_count:desc");
        worksUrl.searchParams.set("select", "id,title,doi,publication_year,type,primary_location,cited_by_count,open_access");
        worksUrl.searchParams.set("mailto", "rslnft6@gmail.com");
        const worksResponse = await fetch(worksUrl, {
          headers: { "user-agent": "LEARN-FREE/1.0 (mailto:rslnft6@gmail.com)" }
        });
        if (!worksResponse.ok) throw new Error(`OpenAlex works returned ${worksResponse.status}`);
        const worksData = await worksResponse.json();
        for (const work of worksData.results || []) {
          const title = trim(work.title);
          const openalexId = trim(work.id);
          const doi = trim(work.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, "");
          const landingUrl = trim(work.primary_location?.landing_page_url);
          const oaUrl = trim(work.open_access?.oa_url);
          const sourceUrl = landingUrl || oaUrl || (doi ? `https://doi.org/${doi}` : "");
          if (!title || title.length < 8 || !openalexId) continue;
          const workId = `work-${String(openalexId).split("/").pop()}`;
          const workResult = await env.DB.prepare(
            "INSERT OR IGNORE INTO catalog_works (id, scholar_id, openalex_id, title, doi, source_url, publication_year, work_type, venue, citations_count, is_oa, status, source, raw_json, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'openalex', ?, NULL)"
          ).bind(
            workId,
            scholar.id,
            openalexId,
            title,
            doi || null,
            sourceUrl || null,
            Number(work.publication_year || 0) || null,
            trim(work.type) || "research",
            trim(work.primary_location?.source?.display_name),
            Number(work.cited_by_count || 0),
            work.open_access?.is_oa ? 1 : 0,
            JSON.stringify(work)
          ).run();
          if (workResult.meta?.changes) {
            report.worksAdded++;
            report.worksPending++;
          }
        }
      } catch (cause) {
        report.failures.push(String(cause?.message || cause).slice(0, 160));
      }
    }
  }

  if (!options.scheduled || new Date().getUTCHours() % 1 === 0) {
    const sources = ["Crossref", "Zenodo", "DataCite"];
    const source = sources[new Date().getUTCHours() % sources.length];
    try {
      const sync = await syncUnifiedSource(env, source);
      report.failures.push(...(sync.error ? [sync.error] : []));
    } catch (cause) {
      report.failures.push(String(cause?.message || cause).slice(0, 160));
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

function learningSourceMatches(query, lang) {
  const text = query.toLocaleLowerCase();
  const terms = text.split(/\s+/).filter(term => term.length > 1);
  const providers = [
    { id:"khan", name:"Khan Academy", name_ar:"أكاديمية خان", url:"https://www.khanacademy.org/search?page_search_query=", videoUrl:"https://www.youtube.com/@khanacademy/search?query=", keywords:["math","رياضيات","science","علوم","physics","فيزياء","chemistry","كيمياء","biology","أحياء","computer","حاسوب","education","تعليم","english","إنجليزي","history","تاريخ","economics","اقتصاد"], format:"course", video:true },
    { id:"mit", name:"MIT OpenCourseWare", name_ar:"مقررات MIT المفتوحة", url:"https://ocw.mit.edu/search/?q=", videoUrl:"https://ocw.mit.edu/search/?q=", keywords:["computer","حاسوب","science","علوم","physics","فيزياء","engineering","هندسة","math","رياضيات","economics","اقتصاد","business","أعمال","management","إدارة","medicine","طب"], format:"course", video:true },
    { id:"openstax", name:"OpenStax", name_ar:"أوبن ستكس", url:"https://openstax.org/search?query=", videoUrl:"", keywords:["math","رياضيات","science","علوم","physics","فيزياء","chemistry","كيمياء","biology","أحياء","economics","اقتصاد","business","أعمال","sociology","اجتماع","medicine","طب"], format:"text", video:false },
    { id:"teded", name:"TED-Ed", name_ar:"TED-Ed", url:"https://ed.ted.com/search?qs=", videoUrl:"https://ed.ted.com/search?qs=", keywords:["science","علوم","history","تاريخ","psychology","علم النفس","medicine","طب","culture","ثقافة","language","لغة","environment","بيئة","literature","أدب"], format:"video", video:true },
    { id:"freecodecamp", name:"freeCodeCamp", name_ar:"فري كود كامب", url:"https://www.freecodecamp.org/search/?query=", videoUrl:"https://www.youtube.com/@freecodecamp/search?query=", keywords:["code","برمج","coding","برمجة","computer","حاسوب","python","javascript","web","ويب","ai","ذكاء اصطناعي","data","بيانات","cyber","أمن"], format:"course", video:true },
    { id:"gcf", name:"GCFGlobal", name_ar:"GCF العالمية", url:"https://edu.gcfglobal.org/en/search/?q=", videoUrl:"https://edu.gcfglobal.org/en/search/?q=", keywords:["excel","إكسل","computer","حاسوب","office","أوفيس","digital","رقمي","word","إكسل","internet","إنترنت","career","عمل"], format:"course", video:true },
    { id:"microsoft", name:"Microsoft Learn", name_ar:"Microsoft Learn", url:"https://learn.microsoft.com/search/?terms=", videoUrl:"", keywords:["excel","إكسل","azure","cloud","سحابة","computer","حاسوب","power","بيانات","ai","ذكاء اصطناعي","business","أعمال","office","أوفيس","security","أمن"], format:"course", video:false },
    { id:"openlearn", name:"The Open University", name_ar:"الجامعة المفتوحة", url:"https://www.open.edu/openlearn/search", videoUrl:"", keywords:["business","أعمال","management","إدارة","history","تاريخ","science","علوم","education","تعليم","law","قانون","languages","لغات","english","إنجليزي","psychology","علم النفس"], format:"course", video:true },
    { id:"bbc", name:"BBC Learning English", name_ar:"بي بي سي لتعلم الإنجليزية", url:"https://www.bbc.co.uk/learningenglish/search?q=", videoUrl:"https://www.youtube.com/@bbclearningenglish/search?query=", keywords:["english","إنجليزي","language","لغة","grammar","قواعد","pronunciation","نطق","speaking","محادثة","vocabulary","مفردات"], format:"video", video:true },
    { id:"saylor", name:"Saylor Academy", name_ar:"أكاديمية سايلور", url:"https://learn.saylor.org/search/index.php?search=", videoUrl:"", keywords:["business","أعمال","management","إدارة","economics","اقتصاد","computer","حاسوب","history","تاريخ","philosophy","فلسفة","politics","سياسة"], format:"course", video:false }
  ];
  const encoded = encodeURIComponent(query);
  return providers.map(provider => {
    const haystack = `${provider.name} ${provider.name_ar} ${provider.keywords.join(" ")}`.toLocaleLowerCase();
    let score = terms.reduce((total, term) => total + (haystack.includes(term) ? 3 : 0), 0);
    if (provider.format === "video" && /(video|فيديو|شرح|lesson|درس)/.test(text)) score += 4;
    if (!terms.length) score = 0;
    return { ...provider, score, url: `${provider.url}${encoded}`, videoUrl: provider.videoUrl ? `${provider.videoUrl}${encoded}` : "" };
  }).sort((a,b) => b.score-a.score).filter(provider => provider.score > 0).slice(0,8).map(provider => ({
    id: provider.id,
    name: lang === "ar" ? provider.name_ar : provider.name,
    name_en: provider.name,
    url: provider.url,
    videoUrl: provider.videoUrl,
    format: provider.format,
    video: provider.video,
    score: provider.score
  }));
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

async function researchEvidenceAgent(query, lang) {
  const text = trim(query).slice(0, 240);
  if (text.length < 3) return { evidence: [], disclaimer: "A longer question is required." };
  const textKey = text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const relevanceTerms = textKey.split(" ").filter(term => term.length > 2);
  const jobs = [];

  jobs.push((async () => {
    const endpoint = new URL("https://api.openalex.org/works");
    endpoint.searchParams.set("search", text);
    endpoint.searchParams.set("per-page", "10");
    endpoint.searchParams.set("sort", "relevance_score:desc");
    endpoint.searchParams.set("select", "id,doi,title,publication_year,authorships,open_access,primary_location,cited_by_count");
    endpoint.searchParams.set("mailto", "rslnft6@gmail.com");
    const response = await fetch(endpoint, { headers: { "user-agent": "LEARN-FREE/1.0 (mailto:rslnft6@gmail.com)" } });
    if (!response.ok) throw new Error(`OpenAlex returned ${response.status}`);
    const data = await response.json();
    return (data.results || []).map(work => ({
      id: trim(work.id),
      title: trim(Array.isArray(work.title) ? work.title[0] : work.title),
      year: Number(work.publication_year || 0) || null,
      authors: (work.authorships || []).map(item => trim(item.author?.display_name)).filter(Boolean).slice(0, 5),
      doi: trim(work.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, ""),
      open_access: Boolean(work.open_access?.is_oa),
      citations: Number(work.cited_by_count || 0),
      url: trim(work.primary_location?.landing_page_url) || trim(work.doi) || trim(work.id),
      source: "OpenAlex"
    }));
  })());

  jobs.push((async () => {
    const endpoint = new URL("https://api.crossref.org/works");
    endpoint.searchParams.set("query", text);
    endpoint.searchParams.set("rows", "8");
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`Crossref returned ${response.status}`);
    const data = await response.json();
    return (data.message?.items || []).map(work => ({
      id: trim(work.DOI || work.URL || work.title?.[0] || ""),
      title: trim(Array.isArray(work.title) ? work.title[0] : work.title),
      year: Number(Array.isArray(work.published?.["date-parts"]) ? work.published["date-parts"][0]?.[0] : 0) || null,
      authors: (work.author || []).map(item => trim([item.given, item.family].filter(Boolean).join(" "))).filter(Boolean).slice(0, 5),
      doi: trim(work.DOI),
      open_access: false,
      citations: Number(work["is-referenced-by-count"] || 0),
      url: trim(work.URL) || (work.DOI ? `https://doi.org/${trim(work.DOI)}` : ""),
      source: "Crossref"
    }));
  })());

  jobs.push((async () => {
    const endpoint = new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
    endpoint.searchParams.set("query", text);
    endpoint.searchParams.set("format", "json");
    endpoint.searchParams.set("pageSize", "8");
    endpoint.searchParams.set("resultType", "core");
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`Europe PMC returned ${response.status}`);
    const data = await response.json();
    return (data.resultList?.result || []).map(work => ({
      id: trim(work.id || work.pmid),
      title: trim(work.title),
      year: Number(String(work.firstPublicationDate || "").slice(0, 4)) || null,
      authors: trim(work.authorString).split(/,\s*/).filter(Boolean).slice(0, 5),
      doi: trim(work.doi),
      open_access: work.isOpenAccess === "Y",
      citations: Number(work.citedByCount || 0),
      url: work.doi ? `https://doi.org/${trim(work.doi)}` : `https://europepmc.org/article/MED/${trim(work.pmid)}`,
      source: "Europe PMC"
    }));
  })());

  jobs.push((async () => {
    const endpoint = new URL("https://zenodo.org/api/records");
    endpoint.searchParams.set("q", text);
    endpoint.searchParams.set("size", "6");
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`Zenodo returned ${response.status}`);
    const data = await response.json();
    return (data.hits?.hits || []).map(work => ({
      id: trim(work.id),
      title: trim(work.metadata?.title),
      year: Number(String(work.metadata?.publication_date || "").slice(0, 4)) || null,
      authors: (work.metadata?.creators || []).map(item => trim(item.name)).filter(Boolean).slice(0, 5),
      doi: trim(work.metadata?.doi),
      open_access: true,
      citations: 0,
      url: trim(work.links?.html) || `https://zenodo.org/records/${trim(work.id)}`,
      source: "Zenodo"
    }));
  })());

  jobs.push((async () => {
    const endpoint = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
    endpoint.searchParams.set("db", "pubmed");
    endpoint.searchParams.set("term", text);
    endpoint.searchParams.set("retmode", "json");
    endpoint.searchParams.set("retmax", "8");
    const searchResponse = await fetch(endpoint);
    if (!searchResponse.ok) throw new Error(`PubMed search returned ${searchResponse.status}`);
    const searchData = await searchResponse.json();
    const ids = searchData.esearchresult?.idlist || [];
    if (!ids.length) return [];
    const summaryEndpoint = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");
    summaryEndpoint.searchParams.set("db", "pubmed");
    summaryEndpoint.searchParams.set("id", ids.join(","));
    summaryEndpoint.searchParams.set("retmode", "json");
    const summaryResponse = await fetch(summaryEndpoint);
    if (!summaryResponse.ok) throw new Error(`PubMed summary returned ${summaryResponse.status}`);
    const summary = await summaryResponse.json();
    return ids.map(id => summary.result?.[id]).filter(Boolean).map(work => ({
      id: trim(work.uid),
      title: trim(work.title),
      year: Number(String(work.pubdate || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || 0) || null,
      authors: (work.authors || []).map(item => trim(item.name)).filter(Boolean).slice(0, 5),
      doi: trim(work.articleids?.find(item => item.idtype === "doi")?.value),
      open_access: true,
      citations: 0,
      url: `https://pubmed.ncbi.nlm.nih.gov/${trim(work.uid)}/`,
      source: "PubMed"
    }));
  })());

  jobs.push((async () => {
    const endpoint = new URL("https://api.datacite.org/dois");
    endpoint.searchParams.set("query", text);
    endpoint.searchParams.set("page[size]", "6");
    const response = await fetch(endpoint);
    if (!response.ok) throw new Error(`DataCite returned ${response.status}`);
    const data = await response.json();
    return (data.data || []).map(work => ({
      id: trim(work.id),
      title: trim(work.attributes?.titles?.[0]?.title),
      year: Number(work.attributes?.publicationYear || 0) || null,
      authors: (work.attributes?.creators || []).map(item => trim(item.name)).filter(Boolean).slice(0, 5),
      doi: trim(work.attributes?.doi),
      open_access: true,
      citations: Number(work.attributes?.citationCount || 0),
      url: trim(work.attributes?.url) || `https://doi.org/${trim(work.attributes?.doi)}`,
      source: "DataCite"
    }));
  })());

  const settled = await Promise.allSettled(jobs);
  const raw = settled.filter(item => item.status === "fulfilled").flatMap(item => item.value);
  const seen = new Set();
  const evidence = raw.filter(item => {
    if (!item.title || !item.url) return false;
    const titleKey = item.title.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
    const key = item.doi ? `doi:${item.doi.toLocaleLowerCase().replace(/\s/g, "")}` : `title:${titleKey}:${item.year || ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(item => {
    const titleKey = item.title.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
    const relevance = relevanceTerms.reduce((score, term) => score + (titleKey.includes(term) ? 3 : 0), 0);
    return { ...item, relevance };
  }).sort((a, b) =>
    b.relevance - a.relevance
    ||
    Number(b.open_access) - Number(a.open_access)
    || Number(Boolean(b.doi)) - Number(Boolean(a.doi))
    || Number(b.citations) - Number(a.citations)
    || Number(b.year || 0) - Number(a.year || 0)
  ).slice(0, 16).map((item, index) => ({ rank: index + 1, ...item }));
  return {
    query: text,
    lang,
    evidence,
    disclaimer: "Retrieved metadata is evidence to check, not proof of scientific validity or peer-review status."
  };
}

async function handleApi(request, env, url) {
  if (url.pathname === "/api/search/arxiv") {
    if (request.method !== "GET") return error("Method not allowed.", 405);
    const query = trim(url.searchParams.get("q"));
    if (!query || query.length > 160) return error("Search query must be between 1 and 160 characters.");
    return searchArxiv(query);
  }
  if (url.pathname === "/api/agent/research" && request.method === "GET") {
    const query = trim(url.searchParams.get("q")).slice(0, 240);
    const lang = ["ar","en"].includes(trim(url.searchParams.get("lang"))) ? trim(url.searchParams.get("lang")) : "ar";
    if (query.length < 3) return error("Enter a research question of at least 3 characters.");
    try {
      return json(await researchEvidenceAgent(query, lang));
    } catch (cause) {
      console.error("LEARN FREE research evidence agent failed.", cause);
      return json({
        query,
        lang,
        evidence: [],
        unavailable: true,
        disclaimer: "Live evidence could not be retrieved. Do not present an answer as verified."
      }, 502);
    }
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
  if (url.pathname === "/api/search/track" && request.method === "POST") {
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    const term = trim(data?.term).replace(/\s+/g, " ").slice(0, 160).toLocaleLowerCase();
    const lang = ["ar","en","de","fr","es","it","tr","ur","hi","id","zh"].includes(trim(data?.lang)) ? trim(data.lang) : "ar";
    if (term.length < 2) return error("Search term is too short.");
    const useful = Math.max(0, Math.min(100, Number(data?.useful_results) || 0));
    const freeLinks = Math.max(0, Math.min(100, Number(data?.free_links) || 0));
    await env.DB.prepare(
      "INSERT INTO popular_search_terms (term, lang, search_count, useful_results, free_links, last_searched_at, updated_at) VALUES (?, ?, 1, ?, ?, datetime('now'), datetime('now')) ON CONFLICT(term) DO UPDATE SET search_count = search_count + 1, useful_results = CASE WHEN excluded.useful_results > useful_results THEN excluded.useful_results ELSE useful_results END, free_links = CASE WHEN excluded.free_links > free_links THEN excluded.free_links ELSE free_links END, lang = excluded.lang, last_searched_at = datetime('now'), updated_at = datetime('now')"
    ).bind(term, lang, useful, freeLinks).run();
    return json({ saved: true, term });
  }
  if (url.pathname === "/api/search/popular" && request.method === "GET") {
    const lang = ["ar","en","de","fr","es","it","tr","ur","hi","id","zh"].includes(trim(url.searchParams.get("lang"))) ? trim(url.searchParams.get("lang")) : "ar";
    const { results } = await env.DB.prepare(
      "SELECT term, search_count, useful_results, free_links FROM popular_search_terms WHERE lang = ? ORDER BY search_count DESC, useful_results DESC, updated_at DESC LIMIT 12"
    ).bind(lang).all();
    return json({ terms: results || [] });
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
  if (url.pathname === "/api/learning/search" && request.method === "GET") {
    const query = trim(url.searchParams.get("q")).slice(0,160);
    const lang = ["ar","en","de","fr","es","it","tr","ur","hi","id","zh"].includes(trim(url.searchParams.get("lang"))) ? trim(url.searchParams.get("lang")) : "ar";
    if (query.length < 2) return error("Learning search query must contain at least 2 characters.");
    return json({ query, agent:"learning-source-matcher", mode:"guided", disclaimer:"Direct source searches only. LEARN FREE does not copy or certify course content.", matches:learningSourceMatches(query, lang) });
  }
  if (url.pathname === "/api/members/register" && request.method === "POST") {
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    const displayName = trim(data?.display_name);
    const secret = trim(data?.secret);
    const language = ["ar","en","de","fr","es","it","tr","ur","hi","id","zh"].includes(trim(data?.language)) ? trim(data.language) : "ar";
    if (displayName.length < 2 || displayName.length > 48) return error("Display name must be between 2 and 48 characters.");
    if (secret.length < 8 || secret.length > 128) return error("Passphrase must be between 8 and 128 characters.");
    const secretHash = await sha256Text(secret);
    const existing = await env.DB.prepare("SELECT id FROM member_profiles WHERE lower(display_name) = lower(?)").bind(displayName).first();
    if (existing) return error("This display name is already registered.", 409);
    const memberId = crypto.randomUUID();
    await env.DB.prepare(
      "INSERT INTO member_profiles (id, display_name, language, secret_hash) VALUES (?, ?, ?, ?)"
    ).bind(memberId, displayName, language, secretHash).run();
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const token = [...tokenBytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
    const sessionId = await sha256Text(token);
    await env.DB.prepare(
      "INSERT INTO member_sessions (id, member_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))"
    ).bind(sessionId, memberId).run();
    return json({ token, member: { id: memberId, display_name: displayName, language } });
  }
  if (url.pathname === "/api/members/login" && request.method === "POST") {
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    const displayName = trim(data?.display_name);
    const secret = trim(data?.secret);
    if (!displayName || !secret) return error("Display name and passphrase are required.");
    const secretHash = await sha256Text(secret);
    const member = await env.DB.prepare(
      "SELECT id, display_name, language FROM member_profiles WHERE lower(display_name) = lower(?) AND secret_hash = ?"
    ).bind(displayName, secretHash).first();
    if (!member) return error("Invalid display name or passphrase.", 401);
    const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
    const token = [...tokenBytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
    const sessionId = await sha256Text(token);
    await env.DB.prepare(
      "INSERT INTO member_sessions (id, member_id, expires_at) VALUES (?, ?, datetime('now', '+30 days'))"
    ).bind(sessionId, member.id).run();
    return json({ token, member });
  }
  if (url.pathname === "/api/members/me" && request.method === "GET") {
    const member = await requireMember(request, env);
    if (!member) return error("Sign in required.", 401);
    const progress = await env.DB.prepare(
      "SELECT goal, level, completed_steps, updated_at FROM learning_progress WHERE member_id = ?"
    ).bind(member.member_id).first();
    return json({ member: { id: member.member_id, display_name: member.display_name, language: member.language }, progress: progress || null });
  }
  if (url.pathname === "/api/members/progress" && ["GET","POST"].includes(request.method)) {
    const member = await requireMember(request, env);
    if (!member) return error("Sign in required.", 401);
    if (request.method === "GET") {
      const progress = await env.DB.prepare(
        "SELECT goal, level, completed_steps, updated_at FROM learning_progress WHERE member_id = ?"
      ).bind(member.member_id).first();
      return json({ progress: progress || { goal: "", level: "beginner", completed_steps: "[]" } });
    }
    let data;
    try { data = await readJson(request); } catch (cause) { return error(cause.message); }
    const goal = trim(data?.goal).slice(0, 160);
    const level = ["beginner","intermediate","advanced"].includes(trim(data?.level)) ? trim(data.level) : "beginner";
    let completed = [];
    if (Array.isArray(data?.completed_steps)) completed = data.completed_steps.slice(0, 50).map(step => trim(String(step)).slice(0, 160));
    await env.DB.prepare(
      "INSERT INTO learning_progress (member_id, goal, level, completed_steps, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(member_id) DO UPDATE SET goal = excluded.goal, level = excluded.level, completed_steps = excluded.completed_steps, updated_at = excluded.updated_at"
    ).bind(member.member_id, goal, level, JSON.stringify(completed)).run();
    await env.DB.prepare(
      "UPDATE member_profiles SET goal = ?, level = ?, updated_at = datetime('now') WHERE id = ?"
    ).bind(goal, level, member.member_id).run();
    return json({ saved: true, progress: { goal, level, completed_steps: JSON.stringify(completed) } });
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
  if (url.pathname === "/api/catalog/works" && request.method === "GET") {
    const scholarId = trim(url.searchParams.get("scholar")).slice(0, 100);
    let query = "SELECT id, scholar_id, openalex_id, title, doi, source_url, publication_year, work_type, venue, citations_count, is_oa FROM catalog_works WHERE status = 'approved'";
    const values = [];
    if (scholarId) {
      query += " AND scholar_id = ?";
      values.push(scholarId);
    }
    query += " ORDER BY publication_year DESC, citations_count DESC LIMIT 100";
    const works = values.length
      ? await env.DB.prepare(query).bind(...values).all()
      : await env.DB.prepare(query).all();
    return json({ works: works.results || [] });
  }
  if (url.pathname === "/api/catalog/honors" && request.method === "GET") {
    const cursor = trim(url.searchParams.get("cursor")) === "*" ? "*" : trim(url.searchParams.get("cursor")).slice(0, 300);
    const endpoint = new URL("https://api.openalex.org/authors");
    endpoint.searchParams.set("per-page", "100");
    endpoint.searchParams.set("sort", "cited_by_count:desc");
    endpoint.searchParams.set("cursor", cursor || "*");
    endpoint.searchParams.set("select", "id,display_name,orcid,works_count,cited_by_count,x_concepts,last_known_institutions");
    endpoint.searchParams.set("mailto", "rslnft6@gmail.com");
    const response = await fetch(endpoint, { headers: { "user-agent": "LEARN-FREE/1.0 (mailto:rslnft6@gmail.com)" } });
    if (!response.ok) throw new Error(`OpenAlex authors returned ${response.status}`);
    const data = await response.json();
    const scholars = (data.results || []).filter(author => author.id).map(author => ({
      id: author.id,
      name: trim(author.display_name),
      field: (author.x_concepts || []).find(concept => concept.level === 1)?.display_name
        || (author.x_concepts || []).find(concept => concept.display_name)?.display_name
        || "",
      institution: (author.last_known_institutions || []).find(item => item.display_name)?.display_name || "",
      works_count: Number(author.works_count || 0),
      citations_count: Number(author.cited_by_count || 0),
      openalex_id: author.id
    }));
    return json({
      scope: "live global tribute",
      scholars,
      institutions: [],
      nextCursor: trim(data.meta?.next_cursor),
      totalCount: Number(data.meta?.count || 0),
      disclaimer: "Live source-index tribute. The list is paged from OpenAlex and is not a complete roster or scientific ranking."
    });
  }
  if (url.pathname === "/api/catalog/achievements" && request.method === "GET") {
    const scholarId = trim(url.searchParams.get("scholar")).slice(0, 100);
    const sourceQuery = scholarId
      ? "SELECT id, scholar_id, title, title_ar, year, kind, description, source_url, source, featured FROM achievements WHERE scholar_id = ? ORDER BY year DESC LIMIT 100"
      : "SELECT id, scholar_id, title, title_ar, year, kind, description, source_url, source, featured FROM achievements ORDER BY year DESC LIMIT 100";
    const achievements = scholarId
      ? await env.DB.prepare(sourceQuery).bind(scholarId).all()
      : await env.DB.prepare(sourceQuery).all();
    const candidates = await env.DB.prepare(
      "SELECT id, scholar_id, title, title_ar, year, kind, description, source_url, source, status FROM catalog_achievement_candidates WHERE status = 'pending' ORDER BY created_at DESC LIMIT 100"
    ).all();
    return json({
      achievements: achievements.results || [],
      pendingAchievements: candidates.results || [],
      note: "Only source-attributed achievements are public. Candidate achievements remain pending until human-reviewed."
    });
  }
  if (url.pathname === "/api/catalog/unified-search" && request.method === "GET") {
    const query = trim(url.searchParams.get("q")).slice(0, 160);
    const openOnly = trim(url.searchParams.get("open") ) === "1";
    if (query.length < 2) return error("Search query must contain at least 2 characters.");
    let sql = "SELECT id, source, doi, pmid, title, authors, abstract, year, field, language, record_type, source_url, is_free, open_access, license, citations_count FROM unified_records WHERE status = 'approved' AND (lower(title) LIKE lower(?) OR lower(authors) LIKE lower(?) OR lower(field) LIKE lower(?))";
    const values = [`%${query}%`, `%${query}%`, `%${query}%`];
    if (openOnly) sql += " AND open_access = 1";
    sql += " ORDER BY is_free DESC, open_access DESC, citations_count DESC, year DESC LIMIT 100";
    try {
      const { results } = await env.DB.prepare(sql).bind(...values).all();
      return json({ scope: "normalized catalog", query, records: results || [] });
    } catch (cause) {
      if (String(cause?.message || cause).includes("unified_records")) {
        return json({ scope: "normalized catalog pending migration", query, records: [], migration_required: true }, 503);
      }
      throw cause;
    }
  }
  if (url.pathname === "/api/catalog/sync-status" && request.method === "GET") {
    try {
      const { results } = await env.DB.prepare(
        "SELECT source, status, records_seen, records_added, records_updated, cursor, error, duration_ms, started_at, completed_at FROM source_sync_runs ORDER BY started_at DESC LIMIT 100"
      ).all();
      return json({
        runs: results || [],
        disclaimer: "Coverage is incremental and source-limited; protected full text is not copied."
      });
    } catch (cause) {
      if (String(cause?.message || cause).includes("source_sync_runs")) {
        return json({ runs: [], migration_required: true, disclaimer: "Source sync migration is pending." }, 503);
      }
      throw cause;
    }
  }
  if (url.pathname === "/api/catalog/benchmark" && request.method === "GET") {
    try {
      const { results: cases } = await env.DB.prepare(
        "SELECT id, query, language, field, expected_source, expected_type, minimum_relevance FROM search_benchmark_cases WHERE active = 1 ORDER BY field, query LIMIT 100"
      ).all();
      const { results: runs } = await env.DB.prepare(
        "SELECT case_id, provider_set, result_count, free_result_count, relevant_result_count, broken_link_count, score, detail_json, ran_at FROM search_benchmark_runs ORDER BY ran_at DESC LIMIT 100"
      ).all();
      return json({
        scope: "benchmark suite",
        cases: cases || [],
        runs: runs || [],
        target: "Grow toward broad coverage only after measured relevance and free-access checks pass.",
        limit: "This suite does not prove worldwide completeness."
      });
    } catch (cause) {
      if (String(cause?.message || cause).includes("search_benchmark_cases")) {
        return json({ scope: "benchmark suite pending migration", cases: [], runs: [], migration_required: true }, 503);
      }
      throw cause;
    }
  }
  if (url.pathname === "/api/catalog/coverage" && request.method === "GET") {
    const [universities, scholars, sources, catalogLinks, syncState, works, pendingWorks, achievements, pendingAchievements] = await Promise.all([
      env.DB.prepare("SELECT count(*) AS count FROM universities").first(),
      env.DB.prepare("SELECT count(*) AS count FROM scholars").first(),
      env.DB.prepare("SELECT count(*) AS count FROM sources").first(),
      env.DB.prepare("SELECT count(*) AS count FROM university_catalog_links").first(),
      env.DB.prepare("SELECT source, cursor, page_count, record_count, last_synced_at, last_error FROM catalog_sync_state").all(),
      env.DB.prepare("SELECT count(*) AS count FROM catalog_works WHERE status = 'approved'").first(),
      env.DB.prepare("SELECT count(*) AS count FROM catalog_works WHERE status = 'pending'").first(),
      env.DB.prepare("SELECT count(*) AS count FROM achievements").first(),
      env.DB.prepare("SELECT count(*) AS count FROM catalog_achievement_candidates WHERE status = 'pending'").first()
    ]);
    return json({
      scope: "source-indexed catalog",
      universities: universities?.count || 0,
      scholars: scholars?.count || 0,
      sources: sources?.count || 0,
      officialCatalogLinks: catalogLinks?.count || 0,
      approvedWorks: works?.count || 0,
      pendingWorks: pendingWorks?.count || 0,
      achievements: achievements?.count || 0,
      pendingAchievements: pendingAchievements?.count || 0,
      limits: "Institution hierarchies and protected full text are not copied unless an official free source and rights are verified.",
      sync: syncState.results || []
    });
  }
  if (url.pathname === "/api/agents/highlights" && request.method === "GET") {
    const country = trim(url.searchParams.get("country")).slice(0, 80);
    const institution = trim(url.searchParams.get("institution")).slice(0, 120);
    const countryAliases = {
      EG:["EG","Egypt","مصر"], SA:["SA","Saudi Arabia","السعودية"], AE:["AE","United Arab Emirates","الإمارات"],
      IQ:["IQ","Iraq","العراق"], MA:["MA","Morocco","المغرب"], TN:["TN","Tunisia","تونس"], DZ:["DZ","Algeria","الجزائر"],
      JO:["JO","Jordan","الأردن"], US:["US","United States","USA"], GB:["GB","United Kingdom","UK"],
      FR:["FR","France"], DE:["DE","Germany"], IT:["IT","Italy"], ES:["ES","Spain"], TR:["TR","Türkiye","Turkey"],
      IN:["IN","India"], CN:["CN","China"], JP:["JP","Japan"], BR:["BR","Brazil"], AU:["AU","Australia"]
    };
    let scholarQuery = "SELECT id, name, name_ar, field, country, works_count, citations_count, openalex_id FROM scholars";
    const scholarValues = [];
    if (country) {
      const aliases = countryAliases[country] || [country];
      scholarQuery += " WHERE " + aliases.map(() => "lower(country) = lower(?)").join(" OR ");
      scholarValues.push(...aliases);
    }
    scholarQuery += " ORDER BY CASE WHEN featured = 1 THEN 0 ELSE 1 END, citations_count DESC, works_count DESC";
    let institutionQuery = "SELECT id, name, name_ar, country, city, website, openalex_id FROM universities";
    const institutionValues = [];
    if (institution) {
      institutionQuery += " WHERE lower(name) LIKE lower(?) OR lower(name_ar) LIKE lower(?)";
      institutionValues.push(`%${institution}%`, `%${institution}%`);
    }
    institutionQuery += " ORDER BY updated_at DESC";
    const [scholars, institutions, sources] = await Promise.all([
      scholarValues.length ? env.DB.prepare(scholarQuery).bind(...scholarValues).all() : env.DB.prepare(scholarQuery).all(),
      institutionValues.length ? env.DB.prepare(institutionQuery).bind(...institutionValues).all() : env.DB.prepare(institutionQuery).all(),
      env.DB.prepare("SELECT id, name, name_ar, url, kind, description, description_ar FROM sources ORDER BY kind, name").all()
    ]);
    return json({
      updatedAt: new Date().toISOString(),
      filters: { country: country || null, institution: institution || null },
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
  const universityCatalogMatch = url.pathname.match(/^\/api\/universities\/([^/]+)\/catalog$/);
  if (universityCatalogMatch && request.method === "GET") {
    const universityId = decodeURIComponent(universityCatalogMatch[1]);
    const university = await env.DB.prepare(
      "SELECT id, name, name_ar, country, city, website, openalex_id, description FROM universities WHERE id = ?"
    ).bind(universityId).first();
    if (!university) return error("University not found.", 404);
    const [links, content] = await Promise.all([
      env.DB.prepare(
        "SELECT url, label, kind, source, verified, updated_at FROM university_catalog_links WHERE university_id = ? ORDER BY kind, label"
      ).bind(universityId).all(),
      env.DB.prepare(
        "SELECT id, title, title_ar, kind, url, author, license, access_tier, free_access_confirmed FROM university_content WHERE university_id = ? ORDER BY kind, title LIMIT 500"
      ).bind(universityId).all()
    ]);
    return json({
      university,
      links: links.results || [],
      content: content.results || [],
      note: "Content links are provider-hosted; LEARN FREE does not copy protected full text."
    });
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
        const assetRequest = url.pathname === "/" ? new Request(new URL("/", request.url), request) : request;
        const response = await env.ASSETS.fetch(assetRequest);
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

export { agentReport, cleanResourceSubmission, cleanSubmission, learningSourceMatches, researchEvidenceAgent, resourceAgentReport, runAgentCycle };
