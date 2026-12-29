const MODEL_ID = "Qwen3.5-0.8B-q4f16_1-MLC";
const text = {
  en: {
    back: "Back to LEARN FREE",
    title: "On-device learning assistant",
    intro: "This assistant runs an open model in your browser with WebGPU. It does not connect to the portal's index or the internet to answer, and it does not send your question to an AI server.",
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
    intro: "يستخدم هذا المساعد نموذجًا مفتوح المصدر في متصفحك عبر WebGPU. لا يتصل بفهرس الموقع أو الإنترنت للإجابة، ولا يرسل سؤالك إلى خادم ذكاء اصطناعي.",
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
    const stream = await engine.chat.completions.create({
      messages: [
        {
          role: "system",
          content: language === "ar"
            ? "أنت مساعد تعلّم يعمل محليًا. اشرح بوضوح، وميّز الحقائق عن عدم اليقين. لا تدّعِ أنك بحثت في الويب أو تحققت من مصادر حديثة، ووجّه المستخدم لمراجعة المصادر الأصلية في المسائل المهمة. في الأسئلة الصحية، قدّم معلومات تثقيفية عامة فقط؛ لا تشخّص ولا تصف علاجًا أو جرعات، ووجّه المستخدم إلى مختص صحي، وإلى الطوارئ عند وجود أعراض خطيرة."
            : "You are an on-device learning assistant. Explain clearly and distinguish facts from uncertainty. Do not claim to have searched the web or verified current sources; ask users to check original sources for important matters. For health questions, provide general educational information only: do not diagnose or prescribe treatments or dosages. Direct users to a qualified clinician, and to emergency services for severe symptoms."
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
