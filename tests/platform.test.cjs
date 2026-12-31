const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "LEARN_FREE_Global.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];

function createPlatform({ saved = null, failWrite = false, fetchImpl } = {}) {
  const elements = new Map();
  const listeners = new Map();
  let storedFavorites = saved;
  let storedContributions = null;

  const ids = [
    "pathGrid", "topicGrid", "principleGrid", "resourceList",
    "sourceFilter", "sourceCategory", "year", "langBtn", "globalSearch",
    "searchBtn", "searchStatus", "searchResults", "researchFilters", "researchSubject",
    "researchYearFrom", "researchYearTo", "researchAccess", "suggestForm", "suggestTitle",
    "suggestAuthors", "suggestUrl", "suggestIdentifier", "suggestNote", "rightsConfirm",
    "contributionType", "contributionLanguage", "contributionLicense", "contributionCount",
    "contributionDrafts", "exportContributions", "suggestStatus", "courseSearch", "courseSubject",
    "courseLevel", "courseLanguage", "savedOnlyBtn", "courseGrid",
    "catalogStatus"
  ];

  for (const id of ids) {
    elements.set(id, {
      value: id === "sourceCategory" ? "all" : "",
      innerHTML: "",
      textContent: "",
      dataset: id === "exportContributions" ? { contributionCopy: "exportContributions" } : {},
      attributes: {},
      setAttribute(name, value) {
        this.attributes[name] = value;
      },
      addEventListener(type, handler) {
        listeners.set(`${id}:${type}`, handler);
      }
    });
  }

  const pathLabels = ["eyebrow", "title", "intro", "nav"]
    .map(key => ({ dataset: { pathI: key }, textContent: "" }));
  const catalogLabels = ["navCatalog", "eyebrow", "title", "intro"]
    .map(key => ({ dataset: { catalogI: key }, textContent: "" }));

  const document = {
    documentElement: {},
    body: { classList: { toggle() {} } },
    getElementById(id) {
      if (!elements.has(id)) {
        elements.set(id, {
          value: "",
          innerHTML: "",
          attributes: {},
          setAttribute(name, value) {
            this.attributes[name] = value;
          },
          addEventListener() {}
        });
      }
      return elements.get(id);
    },
    querySelectorAll(selector) {
      if (selector === "[data-path-i]") return pathLabels;
      if (selector === "[data-catalog-i]") return catalogLabels;
      if (selector === "[data-contribution-copy]") return [elements.get("exportContributions")];
      return [];
    }
  };

  const localStorage = {
    getItem(key) {
      return key === "learnfree_suggestions" ? storedContributions : storedFavorites;
    },
    setItem(key, value) {
      if (failWrite) throw new Error("storage blocked");
      if (key === "learnfree_suggestions") storedContributions = value;
      else storedFavorites = value;
    }
  };

  vm.runInNewContext(script, {
    document,
    Date,
    Promise,
    Set,
    URL,
    console,
    localStorage,
    navigator: {},
    location: { protocol: "file:" },
    fetch: fetchImpl || (() => {
      throw new Error("The catalog must not fetch during startup.");
    })
  });

  return {
    elements,
    listeners,
    pathLabels,
    catalogLabels,
    getStoredFavorites: () => storedFavorites,
    getStoredContributions: () => storedContributions
  };
}

function cardCount(markup) {
  return (markup.match(/<article class="card">/g) || []).length;
}

test("the embedded application script is valid JavaScript", () => {
  assert.ok(script, "Expected one inline application script.");
  assert.doesNotThrow(() => new vm.Script(script));
});

test("the learning catalog supports search and combined filters", () => {
  const { elements, listeners } = createPlatform();
  assert.equal(cardCount(elements.get("courseGrid").innerHTML), 14);

  elements.get("courseSearch").value = "CS50";
  listeners.get("courseSearch:input")();
  assert.equal(cardCount(elements.get("courseGrid").innerHTML), 2);

  elements.get("courseSearch").value = "";
  elements.get("courseSubject").value = "math";
  elements.get("courseLanguage").value = "en";
  listeners.get("courseSubject:change")();
  listeners.get("courseLanguage:change")();
  assert.equal(cardCount(elements.get("courseGrid").innerHTML), 1);
});

test("saved resources persist and can be filtered", () => {
  const first = createPlatform();
  first.listeners.get("courseGrid:click")({
    target: { closest: () => ({ dataset: { courseSave: "cs50x" } }) }
  });
  assert.match(first.getStoredFavorites(), /cs50x/);

  const restored = createPlatform({ saved: first.getStoredFavorites() });
  restored.listeners.get("savedOnlyBtn:click")();
  assert.equal(cardCount(restored.elements.get("courseGrid").innerHTML), 1);
  assert.match(restored.elements.get("courseGrid").innerHTML, /CS50x/);
});

test("the catalog and learning paths switch to Arabic", () => {
  const { elements, listeners, catalogLabels } = createPlatform();
  listeners.get("langBtn:click")();
  assert.match(elements.get("courseGrid").innerHTML, /مقدمة في علوم الحاسوب/);
  assert.ok(catalogLabels.some(label => label.textContent === "اعثر على درسك التالي."));
});

test("favorite storage failures are disclosed without losing the page", () => {
  const { elements, listeners } = createPlatform({ failWrite: true });
  listeners.get("courseGrid:click")({
    target: { closest: () => ({ dataset: { courseSave: "cs50x" } }) }
  });
  assert.match(elements.get("catalogStatus").textContent, /Browser storage is unavailable/);
  assert.match(elements.get("courseGrid").innerHTML, />Save</);
});

test("research results can be filtered by subject, year, and verified open access", async () => {
  const fetchImpl = url => {
    const body = url.includes("api.openalex.org")
      ? { results: [
          { title: "Open biology study", publication_year: 2022, doi: "https://doi.org/10/open", open_access: { is_oa: true }, primary_topic: { field: { display_name: "Biology" } }, authorships: [] },
          { title: "Older biology study", publication_year: 2018, doi: "https://doi.org/10/old", open_access: { is_oa: true }, primary_topic: { field: { display_name: "Biology" } }, authorships: [] },
          { title: "Closed biology study", publication_year: 2023, doi: "https://doi.org/10/closed", open_access: { is_oa: false }, primary_topic: { field: { display_name: "Biology" } }, authorships: [] }
        ] }
      : url.includes("api.crossref.org")
        ? { message: { items: [] } }
        : { resultList: { result: [
            { title: "Open medical study", firstPublicationDate: "2023-02-01", doi: "10/medical", isOpenAccess: "Y", meshHeadingList: { meshHeading: [{ descriptorName: "Biology" }] } }
          ] } };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  };
  const { elements, listeners } = createPlatform({ fetchImpl });
  elements.get("globalSearch").value = "biology";
  elements.get("researchSubject").value = "biology";
  elements.get("researchYearFrom").value = "2020";
  elements.get("researchYearTo").value = "2024";
  elements.get("researchAccess").value = "open";

  await listeners.get("searchBtn:click")();

  const results = elements.get("searchResults").innerHTML;
  assert.match(results, /Open biology study/);
  assert.match(results, /Open medical study/);
  assert.doesNotMatch(results, /Older biology study|Closed biology study/);
});

test("research filters are translated when switching to Arabic", () => {
  const { elements, listeners } = createPlatform();
  listeners.get("langBtn:click")();
  assert.equal(elements.get("researchSubject").placeholder, "التصفية حسب التخصص…");
  assert.match(elements.get("researchAccess").innerHTML, /المتاح وصوله المفتوح فقط/);
  assert.equal(elements.get("researchYearFrom").attributes["aria-label"], "سنة النشر من");
});

test("knowledge contributions save structured metadata only after rights confirmation", () => {
  const { elements, listeners, getStoredContributions } = createPlatform();
  const submit = () => listeners.get("suggestForm:submit")({
    preventDefault() {},
    target: { reset() {} }
  });
  elements.get("suggestTitle").value = "A research paper";
  elements.get("suggestAuthors").value = "A. Researcher";
  elements.get("suggestUrl").value = "https://example.org/paper";
  elements.get("suggestIdentifier").value = "10.1234/example";
  elements.get("contributionType").value = "research";
  elements.get("contributionLanguage").value = "en";
  elements.get("contributionLicense").value = "open";

  submit();
  assert.equal(getStoredContributions(), null);
  assert.match(elements.get("suggestStatus").innerHTML, /Confirm the rights notice/);

  elements.get("rightsConfirm").checked = true;
  elements.get("suggestUrl").value = "javascript:alert(1)";
  submit();
  assert.equal(getStoredContributions(), null);
  assert.match(elements.get("suggestStatus").innerHTML, /valid public http or https/);

  elements.get("suggestUrl").value = "https://example.org/paper";
  submit();
  const [record] = JSON.parse(getStoredContributions());
  assert.equal(record.status, "local-draft");
  assert.equal(record.identifier, "10.1234/example");
  assert.equal(record.license, "open");
  assert.match(elements.get("suggestStatus").innerHTML, /saved in this browser only/);
  assert.match(elements.get("contributionDrafts").innerHTML, /A research paper/);
});

test("contribution form labels and record types switch to Arabic", () => {
  const { elements, listeners } = createPlatform();
  listeners.get("langBtn:click")();
  assert.equal(elements.get("contributionType").innerHTML.includes("بحث أو مقالة"), true);
  assert.equal(elements.get("exportContributions").textContent, "تصدير المسودات كـ JSON");
});

test("the live honor strip does not contain hardcoded repeated entries", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const entry = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.doesNotMatch(app, /Ibn al-Haytham — Optics and mathematics/);
  assert.doesNotMatch(entry, /Albert Einstein — United States/);
  assert.match(app, /replaceChildren\(\)/);
  assert.match(app, /new Set/);
  assert.doesNotMatch(app, /\(data\.scholars\|\|\[\]\)\.slice/);
  assert.doesNotMatch(app, /\(data\.institutions\|\|\[\]\)\.slice/);
  assert.match(entry, /free-learning-discovery/);
  assert.match(entry, /smart-learning-query/);
  assert.match(entry, /honor-strip-heading/);
});

test("the honor strip uses source-linked scholar and institution records", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const entry = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(app, /api\.openalex\.org\/authors/);
  assert.match(app, /state\.honorCursor/);
  assert.match(app, /30\*60\*1000/);
  assert.match(styles, /\.honor-strip-track a/);
  assert.match(styles, /600s linear infinite/);
  assert.match(styles, /position:sticky/);
  assert.match(entry, /تكريم علماء العالم/);
  assert.doesNotMatch(entry, /honor-filter/);
});

test("search results use canonical deduplication and readable source cards", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const entry = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(app, /canonicalResultUrl/);
  assert.match(app, /cleanProviderText/);
  assert.match(app, /doi:\$\{doi\}/);
  assert.match(app, /<article class="result" dir="auto"/);
  assert.match(app, /result-provider/);
  assert.match(styles, /unicode-bidi:plaintext/);
  assert.match(styles, /overflow-wrap:anywhere/);
  assert.match(entry, /<h1 id="headline"/);
});

test("the interface provides a menu and one unified learning entry", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const entry = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(entry, /<details class="site-menu"/);
  assert.match(entry, /id="free-learning-discovery"/);
  assert.match(entry, /id="honor-strip"/);
  assert.match(entry, /id="community-contribution"/);
  assert.match(entry, /data-open-section="submit-research"/);
  assert.match(entry, /إرسال ورقة للباحثين/);
  assert.match(entry, /تتبع طلبك/);
  assert.doesNotMatch(entry, /github\.com\/rslnft6\/learnfree" target="_blank" rel="noopener">GitHub/);
  assert.doesNotMatch(entry, /smart-learning-level/);
  assert.doesNotMatch(entry, /Learn anything.*Explore everything/);
  assert.match(app, /smart-learning-plan/);
  assert.match(app, /data-menu-section/);
  assert.match(app, /api\.openalex\.org\/authors/);
  assert.match(styles, /\.menu-section\{display:none\}/);
});

test("the unified search expands topics and explains ranking", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const styles = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.match(app, /expandSearchQuery/);
  assert.match(app, /cited_by_count/);
  assert.match(app, /ranking-reason/);
  assert.match(app, /hiddenType\.value="all"/);
  assert.match(app, /search\(\)/);
  assert.match(app, /free-first search|مجاني أولًا/);
  assert.match(app, /astronomy/);
  assert.match(app, /nuclear/);
  assert.match(styles, /\.ranking-reason/);
});

test("the on-device assistant uses live evidence and source links", () => {
  const assistant = fs.readFileSync(path.join(root, "assistant.js"), "utf8");
  assert.match(assistant, /\/api\/agent\/research/);
  assert.match(assistant, /Retrieved evidence records/);
  assert.match(assistant, /No live evidence records/);
  assert.match(assistant, /appendEvidenceLinks/);
  assert.match(assistant, /api\.crossref\.org\/works/);
  assert.match(assistant, /europepmc\.org/);
  assert.match(assistant, /zenodo\.org\/api\/records/);
  assert.match(assistant, /item\.source/);
});

test("the learning-source agent exposes ranked course and video matches", () => {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const worker = fs.readFileSync(path.join(root, "worker/index.mjs"), "utf8");
  assert.match(app, /searchLearningSources/);
  assert.match(app, /Khan Academy/);
  assert.match(app, /TED-Ed/);
  assert.match(worker, /\/api\/learning\/search/);
  assert.match(worker, /learningSourceMatches/);
  assert.match(worker, /scheduledDiscoveryDue/);
});

test("the web app manifest is valid JSON and points to the app entry", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
  assert.equal(manifest.start_url, "./index.html");
  assert.ok(manifest.icons.some(icon => icon.src === "./learnfree-icon.svg"));
  const entry = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(entry, /<html lang="ar" dir="rtl" translate="yes">/);
  assert.match(entry, /<link rel="manifest" href="\.\/manifest\.webmanifest">/);
  assert.match(entry, /<script src="\.\/app\.js" defer><\/script>/);
  assert.match(entry, /id="open-only" type="checkbox" checked disabled/);
});

test("the new app starts when browser storage is unavailable", () => {
  const appScript = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const ids = [
    "headline", "lang", "query", "field-grid", "resource-grid", "free-learning-paths", "type", "search-form",
    "year", "open-only", "status", "results", "suggest-form", "export-saved", "suggest-status"
  ];
  const elements = new Map(ids.map(id => [id, {
    value: "", innerHTML: "", textContent: "", dataset: {},
    addEventListener() {}
  }]));
  const document = {
    documentElement: {},
    querySelector(selector) { return elements.get(selector.slice(1)); },
    querySelectorAll() { return []; }
  };
  assert.doesNotThrow(() => vm.runInNewContext(appScript, {
    document,
    navigator: { language: "en" },
    localStorage: {
      getItem() { throw new Error("storage blocked"); },
      setItem() { throw new Error("storage blocked"); }
    },
    console: { warn() {}, error() {} },
    URL,
    location: { protocol: "file:" }
  }));
  assert.equal(document.documentElement.lang, "ar");
  assert.match(elements.get("status").textContent, /تعذر الوصول إلى التخزين المحلي/);
  assert.match(elements.get("resource-grid").innerHTML, /Bibliotheca Alexandrina|Harvard Online/);
  assert.match(elements.get("resource-grid").innerHTML, /UNESCO Open Learning/);
  assert.match(elements.get("resource-grid").innerHTML, /Excel Easy/);
  assert.match(elements.get("resource-grid").innerHTML, /freeCodeCamp/);
  assert.doesNotMatch(elements.get("resource-grid").innerHTML, /Gies|Coursera|edX/);
  assert.match(elements.get("free-learning-paths").innerHTML, /OpenLearn/);
});

test("the new app searches providers and omits unsafe result links", async () => {
  const appScript = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const listeners = new Map();
  const ids = [
    "headline", "lang", "query", "field-grid", "resource-grid", "free-learning-paths", "type", "search-form",
    "year", "open-only", "status", "results", "suggest-form", "export-saved", "suggest-status",
    "directory-kind", "directory-field", "directory-query", "directory-institution", "directory-affiliation-wrap",
    "directory-form", "directory-status", "directory-results", "directory-load-more"
  ];
  const elements = new Map(ids.map(id => [id, {
    value: id === "type" ? "all" : id === "directory-kind" ? "scientists" : id === "directory-field" ? "all" : "",
    innerHTML: "", textContent: "", dataset: {}, hidden: false, disabled: false,
    addEventListener(type, handler) { listeners.set(`${id}:${type}`, handler); }
  }]));
  const document = {
    documentElement: {},
    querySelector(selector) { return elements.get(selector.slice(1)); },
    querySelectorAll() { return []; }
  };
  const requests = [];
  const fetch = url => {
    const requestUrl = String(url);
    requests.push(requestUrl);
    if (requestUrl.includes("api.openalex.org/authors")) {
      const request = new URL(requestUrl);
      const nextPage = request.searchParams.get("cursor") === "cursor-authors-next";
      return Promise.resolve({ ok: true, json: () => Promise.resolve({
        results: nextPage
          ? [{ id: "https://openalex.org/A456", display_name: "B. Scientist", works_count: 18, cited_by_count: 70, last_known_institutions: [{ display_name: "Example University" }] }]
          : [{ id: "https://openalex.org/A123", display_name: "A. Scientist", orcid: "https://orcid.org/0000-0000-0000-0001", works_count: 42, cited_by_count: 900, x_concepts: [{ display_name: "History of science" }], last_known_institutions: [{ display_name: "Example University" }] }],
        meta: { next_cursor: nextPage ? null : "cursor-authors-next", count: 2 }
      }) });
    }
    if (requestUrl.includes("api.openalex.org/institutions")) {
      const request = new URL(requestUrl);
      const nextPage = request.searchParams.get("cursor") === "cursor-next";
      return Promise.resolve({ ok: true, json: () => Promise.resolve({
        results: nextPage
          ? [{ id: "https://openalex.org/I456", display_name: "Example Institute", country_code: "EG", type: "education", homepage_url: "https://institute.example", works_count: 120 }]
          : [{ id: "https://openalex.org/I123", display_name: "Example University", country_code: "EG", type: "education", homepage_url: "https://example.edu", works_count: 700 }],
        meta: { next_cursor: nextPage ? null : "cursor-next", count: 32091 }
      }) });
    }
    if (new URL(requestUrl).searchParams.get("filter") === "type:book") {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ results: [
        { id: "https://openalex.org/W123", doi: "10.5678/book", title: "Academic book result", publication_year: 2023, authorships: [{ author: { display_name: "A. Author" } }], open_access: { is_oa: true }, best_oa_location: { landing_page_url: "https://repository.example/open-book" } }
      ] }) });
    }
    if (requestUrl.includes("/api/search/arxiv")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ results: [
        { id: "https://arxiv.org/abs/1234.56789", title: "arXiv learning paper", authors: "A. Author", year: "2025", url: "https://arxiv.org/abs/1234.56789", is_oa: true }
      ] }) });
    }
    if (requestUrl.includes("archive.org/advancedsearch.php")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ response: { docs: [
        { identifier: "learning-book", title: "Internet Archive learning book", creator: "A. Author", date: "2024", mediatype: "texts" }
      ] } }) });
    }
    if (requestUrl.includes("api.archives-ouvertes.fr")) {
      return Promise.resolve({ ok: true, json: () => Promise.resolve({ response: { docs: [
        { uri_s: "https://hal.science/hal-123", title_s: ["HAL open research"], authFullName_s: ["A. Author"], producedDateY_i: 2025 }
      ] } }) });
    }
    if (requestUrl.includes("/api/library")) {
      return Promise.resolve({ ok: false, status: 503, json: () => Promise.resolve({ error: "Database unavailable" }) });
    }
    const body = requestUrl.includes("api.crossref.org")
      ? { message: { items: [
          { title: ["Accessible result"], URL: "https://example.org/result", DOI: "10.1/example" },
          { title: ["Unsafe result"], URL: "javascript:alert(1)" }
        ] } }
      : requestUrl.includes("api.openalex.org/works")
        ? { results: [
          { id: "https://openalex.org/WOA", doi: "10.9876/open", title: "Legal open repository version", publication_year: 2024, open_access: { is_oa: true }, best_oa_location: { landing_page_url: "https://repository.example/open-paper", pdf_url: "https://repository.example/open-paper.pdf" } }
        ] }
      : requestUrl.includes("api.openalex.org")
        ? { results: [] }
        : { resultList: { result: [] } };
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  };
  vm.runInNewContext(appScript, {
    document,
    navigator: { language: "en" },
    localStorage: { getItem: () => null, setItem() {} },
    console: { warn() {}, error() {} },
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    fetch,
    location: { protocol: "https:", origin: "https://learnfree.example" }
  });
  assert.match(elements.get("free-learning-paths").innerHTML, /Business foundations|أساسيات الأعمال/);
  assert.match(elements.get("free-learning-paths").innerHTML, /مواد مجانية من مصادرها الأصلية|Free materials from original providers/);
  assert.doesNotMatch(elements.get("resource-grid").innerHTML, /Gies|Coursera|edX/);
  elements.get("query").value = "learning";
  assert.match(elements.get("field-grid").innerHTML, /كل العلوم/);
  assert.match(elements.get("field-grid").innerHTML, /الجراحة والطب السريري/);
  assert.match(elements.get("field-grid").innerHTML, /علوم الذرة والفيزياء النووية/);
  listeners.get("search-form:submit")({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(elements.get("results").innerHTML, /Accessible result/);
  assert.match(elements.get("results").innerHTML, /arXiv learning paper/);
  assert.match(elements.get("results").innerHTML, /Internet Archive learning book/);
  assert.match(elements.get("results").innerHTML, /HAL open research/);
  assert.match(elements.get("results").innerHTML, /href="https:\/\/repository\.example\/open-paper"/);
  assert.match(elements.get("results").innerHTML, /Google Scholar|Semantic Scholar/);
  assert.ok(elements.get("results").innerHTML.indexOf("arXiv learning paper") < elements.get("results").innerHTML.indexOf("HAL open research"));
  assert.doesNotMatch(elements.get("results").innerHTML, /Unsafe result|javascript:/);
  assert.match(elements.get("status").textContent, /تعذر الاتصال ببعض المصادر/);

  elements.get("type").value = "courses";
  listeners.get("search-form:submit")({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(elements.get("results").innerHTML, /MIT OpenCourseWare|Open Yale Courses/);
  assert.match(elements.get("status").textContent, /وكيل التعلم وجد 8 مصدرًا رسميًا/);

  listeners.get("lang:click")();
  assert.equal(document.documentElement.lang, "en");
  assert.match(elements.get("free-learning-paths").innerHTML, /Free materials from original providers/);
  assert.doesNotMatch(elements.get("resource-grid").innerHTML, /Gies|Coursera|edX/);
  assert.match(elements.get("field-grid").innerHTML, /All sciences/);
  assert.match(elements.get("field-grid").innerHTML, /Atomic &amp; nuclear science/);
  assert.equal(elements.get("type").value, "courses");
  assert.match(elements.get("results").innerHTML, /LEARN FREE learning-source agent|learning-source agent result/);

  elements.get("type").value = "people";
  listeners.get("search-form:submit")({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(elements.get("results").innerHTML, /A\. Scientist/);
  assert.match(elements.get("results").innerHTML, /History of science/);

  elements.get("type").value = "universities";
  listeners.get("search-form:submit")({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(elements.get("results").innerHTML, /Example University/);

  elements.get("type").value = "books";
  listeners.get("search-form:submit")({ preventDefault() {} });
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(elements.get("results").innerHTML, /Academic book result/);
  assert.match(elements.get("results").innerHTML, /href="https:\/\/repository\.example\/open-book"/);

  elements.get("directory-query").value = "Ibn al-Haytham";
  elements.get("directory-field").value = "History & archaeology";
  await listeners.get("directory-form:submit")({ preventDefault() {} });
  assert.match(elements.get("directory-results").innerHTML, /A\. Scientist/);
  assert.match(elements.get("directory-status").textContent, /Found/);

  elements.get("directory-query").value = "History";
  elements.get("directory-institution").value = "Example University";
  await listeners.get("directory-form:submit")({ preventDefault() {} });
  assert.match(elements.get("directory-status").textContent, /Example University/);
  const affiliationSearch = requests.map(url => new URL(url)).find(url =>
    url.hostname === "api.openalex.org" &&
    url.pathname === "/authors" &&
    url.searchParams.has("filter")
  );
  assert.ok(affiliationSearch);
  assert.equal(affiliationSearch.searchParams.get("filter"), "last_known_institutions.id:I123");
  assert.equal(affiliationSearch.searchParams.get("search"), "History History & archaeology");
  assert.equal(elements.get("directory-load-more").hidden, false);
  assert.match(elements.get("directory-status").textContent, /of 2 researcher profiles indexed in OpenAlex/);
  await listeners.get("directory-load-more:click")();
  assert.match(elements.get("directory-results").innerHTML, /B\. Scientist/);
  assert.match(elements.get("directory-status").textContent, /2 of 2 OpenAlex records/);
  assert.equal(elements.get("directory-load-more").hidden, true);

  elements.get("directory-kind").value = "universities";
  listeners.get("directory-kind:change")();
  assert.equal(elements.get("directory-affiliation-wrap").hidden, true);
  await listeners.get("directory-form:submit")({ preventDefault() {} });
  assert.match(elements.get("directory-results").innerHTML, /Example University/);
  assert.match(elements.get("directory-status").textContent, /of 32,091 education institutions indexed in OpenAlex/);
  assert.equal(elements.get("directory-load-more").hidden, false);
  await listeners.get("directory-load-more:click")();
  assert.match(elements.get("directory-results").innerHTML, /Example Institute/);
  assert.equal(elements.get("directory-load-more").hidden, true);

  elements.get("directory-query").value = "";
  elements.get("directory-field").value = "all";
  await listeners.get("directory-form:submit")({ preventDefault() {} });
  const globalInstitutionsRequest = requests.map(url => new URL(url)).find(url =>
    url.hostname === "api.openalex.org" &&
    url.pathname === "/institutions" &&
    url.searchParams.get("filter") === "type:education" &&
    !url.searchParams.has("search")
  );
  assert.ok(globalInstitutionsRequest);
  assert.equal(globalInstitutionsRequest.searchParams.get("sort"), "works_count:desc");

  elements.get("directory-kind").value = "libraries";
  elements.get("directory-query").value = "climate change & culture";
  await listeners.get("directory-form:submit")({ preventDefault() {} });
  assert.match(elements.get("directory-results").innerHTML, /Bibliotheca Alexandrina/);
  assert.match(elements.get("directory-results").innerHTML, /Library of Congress/);
  assert.match(elements.get("directory-results").innerHTML, /Digital Public Library of America \(DPLA\)/);
  assert.match(elements.get("directory-results").innerHTML, /https:\/\/dp\.la\/search\?q=climate%20change%20%26%20culture/);
  assert.match(elements.get("directory-results").innerHTML, /https:\/\/catalog\.archives\.gov\/search\?q=climate%20change%20%26%20culture/);
});
