const MODEL_ID = "Qwen3.5-0.8B-q4f16_1-MLC";
const text = {
  en: {
    back: "Back to LEARN FREE",
    title: "On-device learning assistant",
    intro: "This assistant runs an open model in your browser with WebGPU. It retrieves source metadata through LEARN FREE and, when needed, directly from OpenAlex. It does not send your question to an AI server.",
    model: "Local model",
    modelInfo: "Compressed Qwen3.5-0.8B. It needs about 1.6 GB of GPU memory; requirements vary by browser and device.",
    disclosure: "The first run needs an internet connection to download model files from their providers into browser-managed storage. Nothing downloads until you consent and select the button. Browsers may later clear these files, so offline use is not guaranteed.",
    consent: "I agree to download the large model files and store them in this browser.",
    load: "Load model on this device",
    loading: "Loading the model…",
    ready: "Model ready. Prompts are processed locally in this tab.",
    license: "Model license:",
    chat: "Ask the assistant",
    limits: "It does not monitor your searches or data or infer your needs automatically. Enter what you want to explore, and verify important facts with original sources.",
    empty: "The conversation will appear here after the model loads.",
    question: "Your question",
    placeholder: "Write a question or topic you want to understand…",
    send: "Send question",
    clear: "Clear conversation",
    webgpu: "This browser does not provide WebGPU. Try a supported, up-to-date browser on a compatible device.",
    consentRequired: "Agree to the model download first.",
    loadError: "The local model could not be loaded: ",
    answerError: "The response failed. Your question remains in the input; try again.",
    generating: "Generating a response locally…",
    cleared: "Conversation cleared.",
    welcome: "You can now ask a learning question. The model has no live web access."
  },
  ar: {
    back: "العودة إلى البوابة",
    title: "مساعد تعلّم يعمل على جهازك",
    intro: "يستخدم هذا المساعد نموذجًا مفتوح المصدر في متصفحك عبر WebGPU. يسترجع السجلات العلمية عبر LEARN FREE وعند الحاجة مباشرة من OpenAlex، ولا يرسل سؤالك إلى خادم ذكاء اصطناعي.",
    model: "النموذج المحلي",
    modelInfo: "Qwen3.5-0.8B مضغوط. يحتاج قرابة 1.6 غيغابايت من ذاكرة GPU؛ وقد تختلف المتطلبات حسب الجهاز والمتصفح.",
    disclosure: "يتطلب التشغيل الأول اتصالًا لتنزيل ملفات النموذج من مزوديها وحفظها في ذاكرة المتصفح. لا يبدأ التنزيل إلا بعد موافقتك والضغط على الزر. قد يمسح المتصفح هذه الملفات لاحقًا، لذلك لا نضمن العمل دون اتصال.",
    consent: "أوافق على تنزيل ملفات النموذج الكبيرة وتخزينها في المتصفح.",
    load: "تحميل النموذج محليًا",
    loading: "جارٍ تحميل النموذج…",
    ready: "النموذج جاهز. تتم معالجة الأسئلة محليًا في علامة التبويب هذه.",
    license: "ترخيص النموذج:",
    chat: "اسأل المساعد",
    limits: "لا يراقب بحثك أو بياناتك ولا يستنتج احتياجاتك تلقائيًا. اكتب ما تريد؛ وتحقق من المعلومات المهمة عبر مصادرها الأصلية.",
    empty: "ستظهر المحادثة هنا بعد تحميل النموذج.",
    question: "سؤالك",
    placeholder: "اكتب سؤالك أو الموضوع الذي تريد فهمه…",
    send: "أرسل السؤال",
    clear: "مسح المحادثة",
    webgpu: "هذا المتصفح لا يدعم WebGPU. جرّب متصفحًا حديثًا مدعومًا على جهاز متوافق.",
    consentRequired: "وافق على تنزيل النموذج أولًا.",
    loadError: "تعذر تحميل النموذج المحلي: ",
    answerError: "تعذر إنشاء الإجابة. بقي سؤالك في الحقل؛ حاول مرة أخرى.",
    generating: "جارٍ إنشاء إجابة محليًا…",
    cleared: "تم مسح المحادثة.",
    welcome: "يمكنك الآن طرح سؤال تعليمي. لا يملك النموذج اتصالًا مباشرًا بالويب."
  }
};

let language = navigator.language.toLowerCase().startsWith("ar") ? "ar" : "en";
try {
  const savedLanguage = JSON.parse(localStorage.getItem("lf-lang") || "null");
  if (savedLanguage === "ar" || savedLanguage === "en") language = savedLanguage;
} catch (error) {
  console.warn("LEARN FREE could not read the saved language preference.", error);
}
const copy = text[language];
document.documentElement.lang = language;
document.documentElement.dir = language === "ar" ? "rtl" : "ltr";

const byId = id => document.getElementById(id);
const setText = (id, value) => { byId(id).textContent = value; };
setText("back-link", copy.back);
setText("page-title", copy.title);
setText("intro", copy.intro);
setText("model-title", copy.model);
setText("model-info", copy.modelInfo);
setText("download-disclosure", copy.disclosure);
setText("consent-label", copy.consent);
setText("load-model", copy.load);
setText("license-label", copy.license);
setText("chat-title", copy.chat);
setText("limits", copy.limits);
setText("transcript-empty", copy.empty);
setText("question-label", copy.question);
setText("send-question", copy.send);
setText("clear-chat", copy.clear);
byId("question").placeholder = copy.placeholder;

const loadButton = byId("load-model");
const consent = byId("download-consent");
const status = byId("model-status");
const progress = byId("load-progress");
const sendButton = byId("send-question");
const question = byId("question");
const transcript = byId("transcript");
const form = byId("chat-form");
const conversation = [];
let engine = null;
let loading = false;
let generating = false;

consent.addEventListener("change", () => {
  loadButton.disabled = loading || !consent.checked || !navigator.gpu;
});

if (!navigator.gpu) {
  loadButton.disabled = true;
  status.textContent = copy.webgpu;
} else {
  status.textContent = copy.consentRequired;
  loadButton.disabled = true;
}

loadButton.addEventListener("click", async () => {
  if (loading || engine) return;
  if (!consent.checked) {
    status.textContent = copy.consentRequired;
    return;
  }
  loading = true;
  loadButton.disabled = true;
  progress.hidden = false;
  status.textContent = copy.loading;
  const worker = new Worker(new URL("./assistant.worker.js", import.meta.url), { type: "module" });
  try {
    const { CreateWebWorkerMLCEngine } = await import("@mlc-ai/web-llm");
    engine = await CreateWebWorkerMLCEngine(worker, MODEL_ID, {
      appConfig: { cacheBackend: "cache" },
      initProgressCallback: report => {
        status.textContent = report.text || copy.loading;
        if (Number.isFinite(report.progress)) progress.value = report.progress;
      }
    });
    status.textContent = copy.ready;
    loadButton.textContent = copy.ready;
    sendButton.disabled = false;
    question.focus();
  } catch (error) {
    worker.terminate();
    console.error("LEARN FREE could not initialize the on-device model.", error);
    status.textContent = `${copy.loadError}${error instanceof Error ? error.message : String(error)}`;
    loadButton.disabled = !consent.checked;
  } finally {
    loading = false;
  }
});

function appendMessage(role, content) {
  const empty = byId("transcript-empty");
  if (empty) empty.remove();
  const message = document.createElement("article");
  message.className = "local-ai-message";
  message.dataset.role = role;
  message.textContent = content;
  transcript.append(message);
  message.scrollIntoView({ block: "nearest" });
  return message;
}

async function retrieveResearchEvidence(prompt) {
  const endpoint = new URL("/api/agent/research", location.origin);
  endpoint.searchParams.set("q", prompt);
  endpoint.searchParams.set("lang", language);
  try {
    const response = await fetch(endpoint, { headers: { Accept: "application/json" } });
    if (response.ok) {
      const payload = await response.json();
      if (payload.evidence?.length) return payload;
    }
  } catch (error) {
    console.warn("LEARN FREE same-origin evidence retrieval failed.", error);
  }
  const jobs = [];
  jobs.push((async () => {
    const endpoint = new URL("https://api.openalex.org/works");
    endpoint.searchParams.set("search", prompt);
    endpoint.searchParams.set("per-page", "8");
    endpoint.searchParams.set("sort", "relevance_score:desc");
    endpoint.searchParams.set("select", "id,doi,title,publication_year,authorships,open_access,primary_location,cited_by_count");
    endpoint.searchParams.set("mailto", "rslnft6@gmail.com");
    const response = await fetch(endpoint);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.results || []).map(work => ({
      id: work.id || "", title: cleanAssistantText(work.title),
      year: Number(work.publication_year || 0) || null,
      authors: (work.authorships || []).map(item => item.author?.display_name).filter(Boolean).slice(0, 5),
      doi: String(work.doi || "").replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, ""),
      open_access: Boolean(work.open_access?.is_oa),
      citations: Number(work.cited_by_count || 0),
      url: work.primary_location?.landing_page_url || work.doi || work.id,
      source: "OpenAlex"
    }));
  })());
  jobs.push((async () => {
    const endpoint = new URL("https://api.crossref.org/works");
    endpoint.searchParams.set("query", prompt);
    endpoint.searchParams.set("rows", "8");
    const response = await fetch(endpoint);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.message?.items || []).map(work => ({
      id: work.DOI || "", title: cleanAssistantText(Array.isArray(work.title) ? work.title[0] : work.title),
      year: Number(work.published?.["date-parts"]?.[0]?.[0] || 0) || null,
      authors: (work.author || []).map(item => [item.given, item.family].filter(Boolean).join(" ")).filter(Boolean).slice(0, 5),
      doi: work.DOI || "", open_access: false,
      citations: Number(work["is-referenced-by-count"] || 0),
      url: work.URL || (work.DOI ? `https://doi.org/${work.DOI}` : ""),
      source: "Crossref"
    }));
  })());
  jobs.push((async () => {
    const endpoint = new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");
    endpoint.searchParams.set("query", prompt);
    endpoint.searchParams.set("format", "json");
    endpoint.searchParams.set("pageSize", "8");
    endpoint.searchParams.set("resultType", "core");
    const response = await fetch(endpoint);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.resultList?.result || []).map(work => ({
      id: work.id || work.pmid || "", title: cleanAssistantText(work.title),
      year: Number(String(work.firstPublicationDate || "").slice(0, 4)) || null,
      authors: String(work.authorString || "").split(/,\s*/).filter(Boolean).slice(0, 5),
      doi: work.doi || "", open_access: work.isOpenAccess === "Y",
      citations: Number(work.citedByCount || 0),
      url: work.doi ? `https://doi.org/${work.doi}` : `https://europepmc.org/article/MED/${work.pmid}`,
      source: "Europe PMC"
    }));
  })());
  jobs.push((async () => {
    const endpoint = new URL("https://zenodo.org/api/records");
    endpoint.searchParams.set("q", prompt);
    endpoint.searchParams.set("size", "6");
    const response = await fetch(endpoint);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.hits?.hits || []).map(work => ({
      id: String(work.id || ""), title: cleanAssistantText(work.metadata?.title),
      year: Number(String(work.metadata?.publication_date || "").slice(0, 4)) || null,
      authors: (work.metadata?.creators || []).map(item => item.name).filter(Boolean).slice(0, 5),
      doi: work.metadata?.doi || "", open_access: true,
      citations: 0,
      url: work.links?.html || `https://zenodo.org/records/${work.id}`,
      source: "Zenodo"
    }));
  })());
  jobs.push((async () => {
    const endpoint = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");
    endpoint.searchParams.set("db", "pubmed");
    endpoint.searchParams.set("term", prompt);
    endpoint.searchParams.set("retmode", "json");
    endpoint.searchParams.set("retmax", "8");
    const response = await fetch(endpoint);
    if (!response.ok) return [];
    const searchData = await response.json();
    const ids = searchData.esearchresult?.idlist || [];
    if (!ids.length) return [];
    const summaryEndpoint = new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");
    summaryEndpoint.searchParams.set("db", "pubmed");
    summaryEndpoint.searchParams.set("id", ids.join(","));
    summaryEndpoint.searchParams.set("retmode", "json");
    const summaryResponse = await fetch(summaryEndpoint);
    if (!summaryResponse.ok) return [];
    const summary = await summaryResponse.json();
    return ids.map(id => summary.result?.[id]).filter(Boolean).map(work => ({
      id: work.uid || "", title: cleanAssistantText(work.title),
      year: Number(String(work.pubdate || "").match(/\b(?:19|20)\d{2}\b/)?.[0] || 0) || null,
      authors: (work.authors || []).map(item => item.name).filter(Boolean).slice(0, 5),
      doi: String(work.articleids?.find(item => item.idtype === "doi")?.value || ""),
      open_access: true,
      citations: 0,
      url: `https://pubmed.ncbi.nlm.nih.gov/${work.uid}/`,
      source: "PubMed"
    }));
  })());
  jobs.push((async () => {
    const endpoint = new URL("https://api.datacite.org/dois");
    endpoint.searchParams.set("query", prompt);
    endpoint.searchParams.set("page[size]", "6");
    const response = await fetch(endpoint);
    if (!response.ok) return [];
    const data = await response.json();
    return (data.data || []).map(work => ({
      id: work.id || "", title: cleanAssistantText(work.attributes?.titles?.[0]?.title),
      year: Number(work.attributes?.publicationYear || 0) || null,
      authors: (work.attributes?.creators || []).map(item => item.name).filter(Boolean).slice(0, 5),
      doi: work.attributes?.doi || "", open_access: true,
      citations: Number(work.attributes?.citationCount || 0),
      url: work.attributes?.url || (work.attributes?.doi ? `https://doi.org/${work.attributes.doi}` : ""),
      source: "DataCite"
    }));
  })());
  const groups = await Promise.allSettled(jobs);
  const raw = groups.filter(item => item.status === "fulfilled").flatMap(item => item.value);
  const seen = new Set();
  const evidence = raw.filter(item => {
    if (!item.title || !item.url) return false;
    const key = item.doi ? `doi:${item.doi.toLocaleLowerCase()}` : `title:${normalizeEvidenceText(item.title)}:${item.year || ""}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).sort((a, b) => Number(b.open_access)-Number(a.open_access) || Number(Boolean(b.doi))-Number(Boolean(a.doi)) || Number(b.citations)-Number(a.citations) || Number(b.year||0)-Number(a.year||0)).slice(0, 16).map((item,index)=>({rank:index+1,...item}));
  return {
    query: prompt,
    lang: language,
    evidence,
    disclaimer: "Retrieved metadata is evidence to check, not proof of scientific validity or peer-review status."
  };
}

function cleanAssistantText(value) {
  return String(value || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeEvidenceText(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function appendEvidenceLinks(evidence) {
  if (!Array.isArray(evidence) || !evidence.length) return;
  const box = document.createElement("article");
  box.className = "local-ai-message";
  box.dataset.role = "sources";
  const title = document.createElement("b");
  title.textContent = language === "ar" ? "المصادر المسترجعة:" : "Retrieved sources:";
  box.append(title);
  evidence.slice(0, 6).forEach(item => {
    const link = document.createElement("a");
    link.href = item.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = `${item.title}${item.year ? ` (${item.year})` : ""}${item.source ? ` — ${item.source}` : ""}`;
    link.style.display = "block";
    box.append(link);
  });
  transcript.append(box);
}

byId("clear-chat").addEventListener("click", () => {
  if (generating) return;
  conversation.length = 0;
  transcript.replaceChildren();
  const empty = document.createElement("p");
  empty.id = "transcript-empty";
  empty.textContent = copy.cleared;
  transcript.append(empty);
  status.textContent = copy.cleared;
});

form.addEventListener("submit", async event => {
  event.preventDefault();
  const prompt = question.value.trim();
  if (!engine || !prompt || generating) return;
  generating = true;
  sendButton.disabled = true;
  question.disabled = true;
  status.textContent = copy.generating;
  appendMessage("user", prompt);
  const response = appendMessage("assistant", "");
  const nextConversation = [...conversation, { role: "user", content: prompt }];
  try {
    let retrieved = null;
    try {
      retrieved = await retrieveResearchEvidence(prompt);
    } catch (error) {
      console.warn("LEARN FREE could not retrieve research evidence.", error);
    }
    const evidenceContext = retrieved?.evidence?.length
      ? `Retrieved evidence records (metadata only):\n${retrieved.evidence.map(item => `- ${item.title}; ${item.authors?.join(", ") || "Unknown authors"}; ${item.year || "Unknown year"}; DOI ${item.doi || "none"}; Open access indicated: ${item.open_access ? "yes" : "unknown/no"}; Source ${item.source || "unknown"}; URL ${item.url}`).join("\n")}`
      : "No live evidence records were retrieved. State this explicitly and do not claim a verified source.";
    const stream = await engine.chat.completions.create({
      messages: [
        {
          role: "system",
          content: language === "ar"
            ? `أنت مساعد بحث تعلّم يعمل محليًا. الإجابة يجب أن تنطلق فقط من السجلات المسترجعة أدناه. سمّ ادعاءً عن الميتاداتا ولا تدّعِ أنها مراجعة أقران أو حقيقة مؤكدة. لا تخترع مصادر أو روابط أو استشهادات. ميّز ماتوصلت إليه من الاستنتاج. إذا لم يكفِ دليل، قل ذلك. \n${evidenceContext}\nفي الأسئلة الصحية، قدّم معلومات تثقيفية عامة فقط؛ لا تشخص ولا تصف علاجًا أو جرعات، ووجّه المستخدم إلى مختص وإلى الطوارئ عند وجود أعراض خطيرة.`
            : `You are an on-device research learning assistant. Base answers only on the retrieved evidence records below. Do not claim that metadata proves peer review or scientific validity. Never invent sources, links, or citations. Separate retrieved evidence from your inference. If evidence is insufficient, state that clearly.\n${evidenceContext}\nFor health questions, provide general education only; do not diagnose or prescribe treatments or dosages. Direct users to a clinician and emergency services for severe symptoms.`
        },
        ...conversation.slice(-8),
        { role: "user", content: prompt }
      ],
      stream: true,
      temperature: 0.3,
      max_tokens: 512
    });
    let answer = "";
    for await (const chunk of stream) {
      answer += chunk.choices?.[0]?.delta?.content || "";
      response.textContent = answer;
    }
    if (!answer.trim()) throw new Error("The model returned an empty response.");
    conversation.push(...nextConversation, { role: "assistant", content: answer });
    question.value = "";
    appendEvidenceLinks(retrieved?.evidence);
    status.textContent = copy.welcome;
  } catch (error) {
    response.remove();
    console.error("LEARN FREE on-device response generation failed.", error);
    status.textContent = copy.answerError;
  } finally {
    generating = false;
    sendButton.disabled = false;
    question.disabled = false;
    question.focus();
  }
});
