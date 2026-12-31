/* LEARN FREE — multilingual federated search. No account, tracking or API key required. */
(() => {
"use strict";
const $=s=>document.querySelector(s);
let storageUnavailable=false;
function readStored(key,fallback){try{const value=localStorage.getItem(key);return value===null?fallback:JSON.parse(value)}catch(error){storageUnavailable=true;console.warn("LEARN FREE could not read browser storage.",error);return fallback}}
function writeStored(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch(error){storageUnavailable=true;console.warn("LEARN FREE could not write browser storage.",error);$("#status").textContent=state.lang==="ar"?"تعذر الوصول إلى التخزين المحلي في هذا المتصفح.":"Browser storage is unavailable; changes may not persist.";return false}}
const preferredLanguage=readStored("lf-lang","ar");
const storedSaved=readStored("lf-saved",[]);
const supportedLanguages=["ar","en","de","fr","es","it","tr","ur","hi","id","zh"];
const state={lang:supportedLanguages.includes(preferredLanguage)?preferredLanguage:"ar",results:[],saved:new Set(Array.isArray(storedSaved)?storedSaved.filter(x=>typeof x==="string"):[]),communityResources:[],query:"",searchId:0,directorySearchId:0,directoryCursor:"",directoryInstitutionQuery:"",directoryInstitutionCount:0,directoryTotalCount:0,directoryPageType:"",directoryResearcherQuery:"",directoryAffiliationId:"",honorCursor:"*"};
const dict={
en:{discover:"Discover",fields:"Fields",library:"Open library",rooms:"Rooms",about:"About",eyebrow:"A WORLD OF KNOWLEDGE. OPEN TO EVERYONE.",headline:"Learn anything.<br><em>Explore everything.</em>",lead:"One free gateway to research, books, courses, data, scholars and cultural heritage — connected to original sources around the world.",search:"Search knowledge",category:"Category",from:"Year from",openOnly:"Only records marked open access",all:"All results",research:"Research",books:"Books",courses:"Courses",data:"Data",people:"Scholars",heritage:"Heritage",results:"Search results",resultsLead:"Search across independent scholarly indexes and knowledge catalogs.",emptyStart:"Enter a topic above to begin exploring.",empty:"No results found. Try broader keywords or another category.",loading:"Searching connected sources…",error:"Some providers could not be reached. Available results are shown.",count:"results",open:"Open original source",save:"Save",saved:"Saved",oa:"Open access indicated",unknown:"Access not verified",export:"Export saved IDs",exploreEyebrow:"EXPLORE KNOWLEDGE",fieldsTitle:"Explore by field",fieldsLead:"Start with a discipline, then follow its connections to research, learning and real-world data.",libraryEyebrow:"OPEN RESOURCES",libraryTitle:"A curated open library",libraryLead:"A starting map of trusted providers. Check each provider's access and reuse terms.",missionEyebrow:"OUR PURPOSE",missionTitle:"Knowledge should not be a privilege.",missionText:"LEARN FREE is an independent public-interest initiative connecting people to free learning and open knowledge. We link to original publishers, respect licenses, and do not sell personal data.",privacy:"Privacy first",privacyText:"No advertising trackers and no sale of personal data. Saved items stay in your browser.",rights:"Respect for rights",rightsText:"We index bibliographic metadata and link to original providers. Reuse only under the source's license.",evidence:"Evidence over claims",evidenceText:"Every result identifies its provider. Search metadata is not proof of scientific validity.",howTitle:"How the portal works",howText:"Your query is sent to supported sources in parallel, results are normalized and deduplicated, then shown with source attribution and access indicators. Provider availability and rights remain controlled by each original source.",contributeEyebrow:"HELP THE LIBRARY GROW",contributeTitle:"Suggest a resource",contributeLead:"Only suggest educational material that is freely accessible from its original source and lawful to link.",resourceTitle:"Resource title",originalUrl:"Original URL",resourceType:"Resource type",why:"Why is it useful?",prepare:"Send for human review",footer:"An independent project. Not affiliated with or endorsed by the United Nations, any government, university or publisher.",disclaimer:"Search results are metadata and links. Availability, full text and reuse rights are controlled by each original provider.",lang:"العربية",noAbstract:"No abstract supplied by provider."},
ar:{discover:"اكتشف",fields:"التخصصات",library:"المكتبة المفتوحة",rooms:"غرف النقاش",about:"عن المنصة",eyebrow:"معرفة العالم… متاحة للجميع.",headline:"تعلّم أي شيء.<br><em>اكتشف كل شيء.</em>",lead:"بوابة مجانية واحدة للأبحاث والكتب والمقررات والبيانات والعلماء والتراث الثقافي، تربطك بالمصادر الأصلية حول العالم.",search:"ابحث في المعرفة",category:"التصنيف",from:"من سنة",openOnly:"السجلات المشار فيها بإتاحة مفتوحة فقط",all:"كل النتائج",research:"أبحاث",books:"كتب",courses:"مقررات",data:"بيانات",people:"علماء",heritage:"تراث",results:"نتائج البحث",resultsLead:"بحث موحد في فهارس علمية ومستودعات معرفية مستقلة.",emptyStart:"اكتب موضوعًا في الأعلى لبدء البحث.",empty:"لا توجد نتائج. جرّب كلمات أوسع أو تصنيفًا آخر.",loading:"جارٍ البحث في المصادر المتصلة…",error:"تعذر الاتصال ببعض المصادر. نعرض النتائج المتاحة.",count:"نتيجة",open:"افتح المصدر الأصلي",save:"احفظ",saved:"محفوظ",oa:"إتاحة مفتوحة مذكورة",unknown:"الإتاحة غير متحققة",export:"تصدير المحفوظات",exploreEyebrow:"اكتشف المعرفة",fieldsTitle:"اكتشف حسب المجال",fieldsLead:"ابدأ بتخصص ثم انتقل إلى أبحاثه ومقرراته وبياناته وتطبيقاته.",libraryEyebrow:"مصادر مفتوحة",libraryTitle:"مكتبة مفتوحة منتقاة",libraryLead:"خريطة أولية لمصادر موثوقة. تحقق من شروط الإتاحة وإعادة الاستخدام لدى كل مصدر.",missionEyebrow:"رسالتنا",missionTitle:"المعرفة حق وليست امتيازًا.",missionText:"LEARN FREE مبادرة مستقلة للنفع العام تربط الناس بالتعلم المجاني والمعرفة المفتوحة. نصل إلى الناشرين الأصليين ونحترم التراخيص ولا نبيع البيانات الشخصية.",privacy:"الخصوصية أولًا",privacyText:"لا أدوات تتبع إعلانية ولا بيع للبيانات. العناصر المحفوظة تبقى في متصفحك.",rights:"احترام الحقوق",rightsText:"نفهرس البيانات الببليوغرافية ونربط بالناشر الأصلي. إعادة الاستخدام تخضع لترخيص المصدر.",evidence:"الدليل قبل الادعاء",evidenceText:"كل نتيجة توضح مصدرها. بيانات البحث ليست دليلًا على الصحة العلمية.",howTitle:"كيف تعمل البوابة؟",howText:"يرسل استعلامك بالتوازي إلى المصادر المدعومة، ثم نوحد النتائج ونزيل التكرار ونعرض المصدر ومؤشر الإتاحة. يظل المحتوى وحقوقه تحت سيطرة المصدر الأصلي.",contributeEyebrow:"ساعد المكتبة على النمو",contributeTitle:"اقترح مصدرًا",contributeLead:"اقترح مادة تعليمية متاحة مجانًا من مصدرها الأصلي ويسمح القانون بالربط إليها.",resourceTitle:"عنوان المصدر",originalUrl:"الرابط الأصلي",resourceType:"نوع المصدر",why:"ما فائدته؟",prepare:"إرسال للمراجعة البشرية",footer:"مشروع مستقل، غير تابع للأمم المتحدة أو أي حكومة أو جامعة أو ناشر، ولا يحظى بتأييد أي منها.",disclaimer:"نتائج البحث بيانات وصفية وروابط. الإتاحة والنص الكامل وحقوق إعادة الاستخدام يحددها كل مصدر أصلي.",lang:"English",noAbstract:"لم يقدم المصدر ملخصًا."}
};
dict.en.discoverEyebrow="DISCOVERY ENGINE";
dict.ar.discoverEyebrow="محرك البحث";
Object.assign(dict.en,{resultsLead:"Search independent scholarly indexes. Results rank by topic match first, then DOI, stated access, and date—not scientific quality."});
Object.assign(dict.ar,{resultsLead:"بحث عبر فهارس علمية مستقلة. نرتب النتائج حسب صلتها بالموضوع ثم DOI والإتاحة المذكورة والحداثة، لا كتقييم للجودة العلمية."});
dict.en.universities="Universities";
dict.ar.universities="الجامعات والمؤسسات العلمية";
Object.assign(dict.en,{directoryEyebrow:"KNOWLEDGE DIRECTORY",directoryTitle:"Browse scholars, universities, and libraries",directoryLead:"Search researcher profiles by name or field, narrow them to a university, or browse institution and library records. Profiles reflect OpenAlex coverage, not an official complete faculty roster.",directoryKind:"Directory",directoryField:"Scientific field",directoryQuery:"Name, subject, or keyword",directoryInstitution:"At this university or institute (optional)",directorySearch:"Browse directory",directoryLoadMore:"Load more records",directoryNav:"Directory",allFields:"All fields"});
Object.assign(dict.ar,{directoryEyebrow:"دليل المعرفة",directoryTitle:"تصفّح العلماء والجامعات والمكتبات",directoryLead:"ابحث عن الباحثين بالاسم أو المجال، وحدّد الجامعة، أو استعرض سجلات المؤسسات والمكتبات. ملفات الباحثين حسب تغطية OpenAlex وليست حصرًا رسميًا كاملًا لأعضاء هيئة التدريس.",directoryKind:"نوع الدليل",directoryField:"المجال العلمي",directoryQuery:"اسم أو تخصص أو كلمة مفتاحية",directoryInstitution:"في الجامعة أو المعهد (اختياري)",directorySearch:"استعراض الدليل",directoryLoadMore:"تحميل سجلات أخرى",directoryNav:"الدليل",allFields:"كل المجالات"});
Object.assign(dict.en,{assistantNav:"On-device AI"});
Object.assign(dict.ar,{assistantNav:"مساعد محلي"});
Object.assign(dict.en,{sourceQueueTitle:"Free resource proposals",sourceQueueLead:"Automated checks cover metadata only; a reviewer must confirm free access and lawful linking before approval."});
Object.assign(dict.ar,{sourceQueueTitle:"مقترحات مصادر مجانية",sourceQueueLead:"تتحقق الأدوات آليًا من البيانات فقط؛ ويجب أن يؤكد المراجع الإتاحة المجانية ومشروعية الرابط قبل الاعتماد."});
dict.en.howText+=" The interface is currently localized in Arabic and English; use your browser's translation feature for other languages.";
dict.ar.howText+=" واجهة المنصة متاحة حاليًا بالعربية والإنجليزية؛ ويمكن استخدام ميزة الترجمة في المتصفح للغات الأخرى.";
Object.assign(dict.en,{
  contributorsEyebrow:"OUR COMMUNITY OF KNOWLEDGE",
  contributorsTitle:"Universities, doctors, experts and business developers",
  contributorsLead:"Choose a contribution area to find the appropriate role. Everyone contributes documented work, not false credentials.",
  roleUniversity:"University or educational institution",
  roleUniversityText:"Review courses and recommend official free providers and libraries.",
  roleProfessor:"Professor or academic researcher",
  roleProfessorText:"Provide scientific review, academic guidance, and links to trusted sources.",
  roleDoctor:"Doctor or health expert",
  roleDoctorText:"Review general-health information and content limits; never provide remote diagnosis.",
  roleConsultant:"Business development consultant",
  roleConsultantText:"Build practical learning paths for management, leadership and entrepreneurship.",
  roleManager:"Business development manager",
  roleManagerText:"Develop source partnerships, sustainability and learner experience.",
  roleAI:"AI developer or agent",
  roleAIText:"Build open-source tools for review and discovery; humans retain publication decisions.",
  joinContributors:"Suggest a contribution for review",
  openAIEyebrow:"OPEN SOURCE AI",
  openAITitle:"Open-source repositories and models",
  openAILead:"Official links to public model and tooling repositories. ChatGPT and Claude are commercial services and are not themselves identified here as open-source models.",
  hfText:"Model, dataset and application repositories",
  deepseekText:"Open models and projects; review the license for each release",
  qwenText:"Open model families; verify the official release license",
  mistralText:"Open and partly open projects; verify each release license",
  llamaText:"Model and tooling repositories; some releases have Meta-specific terms",
  openaiText:"Libraries and public repositories; not every OpenAI service is open source",
  communityThanks:"Thank you to everyone who contributes, has contributed, or will contribute: scholars, professors, doctors, universities, developers, reviewers, and learners. May this platform remain a benefit for people everywhere."
});
Object.assign(dict.ar,{
  contributorsEyebrow:"مجتمع المعرفة",
  contributorsTitle:"جامعة، دكاترة، خبراء ومطوّرو أعمال",
  contributorsLead:"اختر مجال المساهمة لتجد المسار المناسب. الكل يساعد بإنجازات موثقة، لا بامتيازات أو شهادات مزيفة.",
  roleUniversity:"جامعة ومؤسسة تعليمية",
  roleUniversityText:"مراجعة المقررات وترشيح دورات ومكتبات مجانية رسمية.",
  roleProfessor:"دكتور وأستاذ جامعي",
  roleProfessorText:"مراجعة علمية وتوجيه طلابي وربط مصادر موثوقة.",
  roleDoctor:"طبيب وخبير صحي",
  roleDoctorText:"إقرار معلومات الصحة العامة ومراجعة حدود المحتوى دون تشخيص عن بُعد.",
  roleConsultant:"مستشار تطوير أعمال",
  roleConsultantText:"بناء مسارات تدريبية في الإدارة والقيادة وريادة الأعمال.",
  roleManager:"مدير تطوير أعمال",
  roleManagerText:"تطوير شراكات المصادر والاستدامة وجودة تجربة المتعلم.",
  roleAI:"مطوّر ووكيل ذكاء اصطناعي",
  roleAIText:"أدوات مفتوحة المصدر للمراجعة والبحث؛ القرار والنشر يبقى للإنسان.",
  joinContributors:"اقترح مساهمة للمراجعة",
  openAIEyebrow:"ذكاء اصطناعي مفتوح المصدر",
  openAITitle:"مستودعات ونماذج مفتوحة المصدر",
  openAILead:"روابط رسمية إلى مستودعات النماذج والأدوات العامة. ChatGPT وClaude خدمات تجارية وليستا نموذجين مفتوحَي المصدر.",
  hfText:"مستودعات النماذج والبيانات والتطبيقات",
  deepseekText:"نماذج ومشاريع ومستودعات مفتوحة وفق تراخيص كل إصدار",
  qwenText:"عائلة نماذج مفتوحة وترخيص لكل إصدار يراجع من البطاقة الرسمية",
  mistralText:"نماذج ومشاريع مفتوحة وشبه مفتوحة؛ راجع حالة الترخيص",
  llamaText:"مستودعات النماذج والأدوات؛ بعض الإصدارات تخضع لشروط Meta",
  openaiText:"أدوات ومكتبات ومستودعات؛ ليست جميع خدمات OpenAI مفتوحة المصدر",
  communityThanks:"شكرًا لكل من ساهم أو سيساهم وسيساعد: العلماء، الأساتذة، الأطباء، الجامعات، المطورون، المراجعون، والمستخدمون. نسأل الله أن يجعل المنصة صدقة جارية نافعها للبشر، وأن يرزقنا جميعًا علمًا نافعًا وبيوتًا من الجنة."
});
const t=k=>dict[state.lang]?.[k]||dict.en[k]||k;
const languageNames={ar:"العربية",en:"English",de:"Deutsch",fr:"Français",es:"Español",it:"Italiano",tr:"Türkçe",ur:"اردو",hi:"हिन्दी",id:"Bahasa Indonesia",zh:"中文"};
const localeCopy={
de:{discover:"Entdecken",fields:"Fachgebiete",library:"Offene Bibliothek",rooms:"Diskussionsräume",about:"Über uns",eyebrow:"WISSEN DER WELT. FÜR ALLE OFFEN.",headline:"Lerne alles.<br><em>Entdecke alles.</em>",lead:"Ein kostenloser Zugang zu Forschung, Büchern, Kursen, Daten, Wissenschaftlern und kulturellem Erbe.",search:"Wissen suchen",category:"Kategorie",from:"Ab Jahr",openOnly:"Nur offene Zugangsangaben",results:"Suchergebnisse",emptyStart:"Geben Sie oben ein Thema ein.",missionTitle:"Wissen darf kein Privileg sein.",lang:"Deutsch",assistantNav:"Lokaler Assistent",directoryNav:"Verzeichnis"},
fr:{discover:"Découvrir",fields:"Domaines",library:"Bibliothèque ouverte",rooms:"Salles de discussion",about:"À propos",eyebrow:"LE SAVOIR DU MONDE. OUVERT À TOUS.",headline:"Apprendre tout.<br><em>Découvrir tout.</em>",lead:"Une passerelle gratuite vers la recherche, les livres, les cours, les données, les chercheurs et le patrimoine culturel.",search:"Rechercher",category:"Catégorie",from:"À partir de",openOnly:"Uniquement les accès ouverts indiqués",results:"Résultats",emptyStart:"Saisissez un sujet ci-dessus.",missionTitle:"Le savoir ne doit pas être un privilège.",lang:"Français",assistantNav:"Assistant local",directoryNav:"Annuaire"},
es:{discover:"Descubrir",fields:"Campos",library:"Biblioteca abierta",rooms:"Salas",about:"Acerca de",eyebrow:"CONOCIMIENTO DEL MUNDO. ABIERTO A TODOS.",headline:"Aprende todo.<br><em>Explora todo.</em>",lead:"Una puerta gratuita a investigación, libros, cursos, datos, académicos y patrimonio cultural.",search:"Buscar conocimiento",category:"Categoría",from:"Desde el año",openOnly:"Solo registros con acceso abierto indicado",results:"Resultados",emptyStart:"Introduce un tema arriba.",missionTitle:"El conocimiento no debe ser un privilegio.",lang:"Español",assistantNav:"Asistente local",directoryNav:"Directorio"},
it:{discover:"Scopri",fields:"Materie",library:"Biblioteca aperta",rooms:"Discussioni",about:"Chi siamo",eyebrow:"LA CONOSCENZA DEL MONDO. APERTA A TUTTI.",headline:"Impara tutto.<br><em>Esplora tutto.</em>",lead:"Un accesso gratuito a ricerca, libri, corsi, dati, studiosi e patrimonio culturale.",search:"Cerca conoscenza",category:"Categoria",from:"Anno da",openOnly:"Solo risultati con accesso aperto indicato",results:"Risultati",emptyStart:"Inserisci un argomento.",missionTitle:"La conoscenza non deve essere un privilegio.",lang:"Italiano",assistantNav:"Assistente locale",directoryNav:"Archivio"},
tr:{discover:"Keşfet",fields:"Alanlar",library:"Açık kütüphane",rooms:"Tartışma odaları",about:"Hakkında",eyebrow:"DÜNYANIN BİLGİSİ. HEPİMİZE AÇIK.",headline:"Her şeyi öğren.<br><em>Her şeyi keşfet.</em>",lead:"Araştırma, kitaplar, kurslar, veriler, bilim insanları ve kültürel mirasa ücretsiz bir kapı.",search:"Bilgide ara",category:"Kategori",from:"Başlangıç yılı",openOnly:"Yalnızca açık erişim belirtilen kayıtlar",results:"Arama sonuçları",emptyStart:"Yukarıya bir konu girin.",missionTitle:"Bilgi bir ayrıcalık olmamalıdır.",lang:"Türkçe",assistantNav:"Yerel yardımcı",directoryNav:"Dizin"},
ur:{discover:"دریافت کریں",fields:"شعبے",library:"آزاد لائبریری",rooms:"بحثی کمرے",about:"تعارف",eyebrow:"دنیا کا علم۔ سب کے لیے مفت۔",headline:"سب کچھ سیکھیں۔<br><em>سب کچھ دریافت کریں۔</em>",lead:"تحقیق، کتابوں، کورسز، ڈیٹا، علماء اور ثقافتی ورثے تک ایک مفت راستہ۔",search:"علم تلاش کریں",category:"زمرہ",from:"سال سے",openOnly:"صرف واضح آزاد رسائی والے ریکارڈ",results:"تلاش کے نتائج",emptyStart:"اوپر کوئی موضوع لکھیں۔",missionTitle:"علم کوئی امتیاز نہیں ہونا چاہیے۔",lang:"اردو",assistantNav:"مقامی معاون",directoryNav:"ڈائریکٹری"},
hi:{discover:"खोजें",fields:"क्षेत्र",library:"खुली लाइब्रेरी",rooms:"चर्चा कक्ष",about:"परिचय",eyebrow:"दुनिया का ज्ञान। सभी के लिए खुला।",headline:"सब सीखें।<br><em>सब खोजें।</em>",lead:"शोध, पुस्तकों, पाठ्यक्रमों, डेटा, विद्वानों और सांस्कृतिक विरासत का निःशुल्क द्वार।",search:"ज्ञान खोजें",category:"श्रेणी",from:"वर्ष से",openOnly:"केवल खुले अभिगम वाले रिकॉर्ड",results:"खोज परिणाम",emptyStart:"ऊपर कोई विषय लिखें।",missionTitle:"ज्ञान विशेषाधिकार नहीं होना चाहिए।",lang:"हिन्दी",assistantNav:"स्थानीय सहायक",directoryNav:"निर्देशिका"},
id:{discover:"Jelajahi",fields:"Bidang",library:"Pustaka terbuka",rooms:"Ruang diskusi",about:"Tentang",eyebrow:"PENGETAHUAN DUNIA. TERBUKA UNTUK SEMUA.",headline:"Pelajari apa saja.<br><em>Jelajahi segalanya.</em>",lead:"Gerbang gratis menuju penelitian, buku, kursus, data, ilmuwan, dan warisan budaya.",search:"Cari pengetahuan",category:"Kategori",from:"Tahun dari",openOnly:"Hanya catatan akses terbuka",results:"Hasil pencarian",emptyStart:"Masukkan topik di atas.",missionTitle:"Pengetahuan bukan hak istimewa.",lang:"Bahasa Indonesia",assistantNav:"Asisten lokal",directoryNav:"Direktori"},
zh:{discover:"探索",fields:"领域",library:"开放图书馆",rooms:"讨论室",about:"关于",eyebrow:"世界知识，开放给每个人。",headline:"学习任何内容。<br><em>探索一切。</em>",lead:"通向研究、图书、课程、数据、学者和文化遗产的免费入口。",search:"搜索知识",category:"分类",from:"起始年份",openOnly:"仅显示标注开放获取的记录",results:"搜索结果",emptyStart:"请在上方输入主题。",missionTitle:"知识不应成为特权。",lang:"中文",assistantNav:"本地助手",directoryNav:"目录"}
};
Object.entries(localeCopy).forEach(([code,copy])=>{dict[code]={...(dict.en||{}),...copy}});
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const normalizeSearchText=value=>String(value??"").normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const safeHttpUrl=value=>{try{const url=new URL(String(value));return url.protocol==="http:"||url.protocol==="https:"?url.href:""}catch{return""}};
const canonicalResultUrl=value=>{const url=safeHttpUrl(value);if(!url)return"";try{const parsed=new URL(url);parsed.hash="";parsed.search="";return parsed.origin+parsed.pathname}catch{return url}};
const cleanProviderText=value=>String(value??"")
  .replace(/&(#x[\da-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(entity,reference)=>{
    if(reference[0]!=="#")return({amp:"&",lt:"<",gt:" >",quot:'"',apos:"'",nbsp:" "})[reference.toLowerCase()]||" ";
    const code=reference[1]?.toLowerCase()==="x"?Number.parseInt(reference.slice(2),16):Number.parseInt(reference.slice(1),10);
    return Number.isInteger(code)&&code>=0&&code<=0x10ffff?String.fromCodePoint(code):" ";
  })
  .replace(/<[^>]*>/g," ")
  .replace(/\s+/g," ")
  .trim();
const resources=[["OpenAlex","Research index","https://openalex.org","Research"],["Crossref","DOI and publication metadata","https://www.crossref.org","Research"],["Europe PMC","Life sciences research","https://europepmc.org","Research"],["PubMed","Biomedical literature","https://pubmed.ncbi.nlm.nih.gov","Research"],["CORE","Open access research discovery","https://core.ac.uk","Research"],["OpenAIRE","Research discovery","https://explore.openaire.eu","Research"],["DOAJ","Open access journals","https://doaj.org","Books"],["DOAB","Open access books","https://www.doabooks.org","Books"],["Open Library","Book discovery","https://openlibrary.org","Books"],["OpenStax","Free textbooks","https://openstax.org","Courses"],["MIT OpenCourseWare","University course materials","https://ocw.mit.edu","Courses"],["OER Commons","Open educational resources","https://oercommons.org","Courses"],["LibreTexts","Open textbooks","https://libretexts.org","Courses"],["OAPEN","Academic open books","https://www.oapen.org","Books"],["Zenodo","Research outputs and datasets","https://zenodo.org","Data"],["DataCite","Research data metadata","https://datacite.org","Data"],["World Bank Data","Development indicators","https://data.worldbank.org","Data"],["NASA Open Data","Earth and space data","https://data.nasa.gov","Data"],["ORCID","Researcher identifiers","https://orcid.org","People"],["Wikidata","Linked knowledge graph","https://www.wikidata.org","People"],["Europeana","Cultural heritage","https://www.europeana.eu","Heritage"],["Library of Congress","Digital collections","https://www.loc.gov","Heritage"],["Qatar Digital Library","Arab and Gulf heritage","https://www.qdl.qa","Heritage"],["Internet Archive","Digitized collections","https://archive.org","Heritage"],["Wikimedia Commons","Freely licensed media","https://commons.wikimedia.org","Heritage"]];
resources.push(["arXiv","Open research preprints","https://arxiv.org","Research"],["HAL","French and international open repository","https://hal.science","Research"],["Google Scholar","Broad scholarly search","https://scholar.google.com","Research"],["Semantic Scholar","AI-powered research discovery","https://www.semanticscholar.org","Research"],["BASE","Academic web search","https://www.base-search.net","Research"],["Bibliotheca Alexandrina","Digital library, manuscripts, and cultural heritage","https://www.bibalex.org","Heritage"],["Open Yale Courses","Free open university courses","https://oyc.yale.edu","Courses"],["Oxford Podcasts","Free lectures and academic talks","https://podcasts.ox.ac.uk","Courses"],["Khan Academy","Free lessons and exercises","https://www.khanacademy.org","Courses"]);
resources.push(["ROR","Research organization registry","https://ror.org","Universities"]);
resources.push(["Digital Public Library of America","Digital collections from US libraries, archives, and museums","https://dp.la","Heritage"],["National Archives Catalog","US archival records and collections","https://catalog.archives.gov","Heritage"]);
resources.push(["UNESCO Open Learning","UNESCO's public course catalog","https://openlearning.unesco.org/","Courses"],["UNESCO Digital Library","UNESCO documents and publications","https://unesdoc.unesco.org/","Heritage"],["UN CC:e-Learn","Free climate learning courses","https://unccelearn.org/","Courses"],["GCFGlobal Excel","Free Excel learning tutorials","https://edu.gcfglobal.org/en/excel/","Courses"],["Excel Easy","Free Excel tutorials","https://www.excel-easy.com/","Courses"],["Project Gutenberg","Public-domain books; check local copyright status","https://www.gutenberg.org/","Books"],["Gallica (BnF)","Digitized collections from France's national library","https://gallica.bnf.fr/","Heritage"],["NYPL Digital Collections","New York Public Library digital collections; rights vary","https://digitalcollections.nypl.org/","Heritage"],["NCBI Bookshelf","Free biomedical books and reports","https://www.ncbi.nlm.nih.gov/books/","Books"],["Biodiversity Heritage Library","Biodiversity and natural-history literature","https://www.biodiversitylibrary.org/","Books"]);
resources.push(["OpenLearn","Free courses from The Open University","https://www.open.edu/openlearn/","Courses"],["freeCodeCamp","Free coding lessons and projects","https://www.freecodecamp.org/learn/","Courses"],["Microsoft Learn","Free technical learning paths","https://learn.microsoft.com/training/","Courses"],["IBM SkillsBuild","Free technology and career learning","https://skillsbuild.org/","Courses"],["Cisco Skills for All","Free networking and technology courses","https://skillsforall.com/","Courses"],["Kaggle Learn","Free data science micro-courses","https://www.kaggle.com/learn","Courses"],["CK-12","Free digital textbooks","https://www.ck12.org/","Courses"],["TED-Ed","Free lessons and talks from educators","https://ed.ted.com/","Courses"],["Crash Course","Free educational video courses","https://thecrashcourse.com/","Courses"],["BBC Learning English","Free English lessons by level","https://www.bbc.co.uk/learningenglish","Courses"]);
resources.push(["Saylor Business Academy","Free business courses","https://www.saylor.org/academies/business/","Courses"],["MIT OpenCourseWare: Management","Free university management materials; video availability varies by course","https://ocw.mit.edu/search/?q=management","Courses"],["OpenLearn: Business & Management","Free business and management courses from The Open University","https://www.open.edu/openlearn/money-business","Courses"]);
const resourceDescriptionsAr={
  "Research index":"فهرس عالمي للأبحاث",
  "DOI and publication metadata":"بيانات النشر ومعرّفات DOI",
  "Life sciences research":"أبحاث علوم الحياة",
  "Biomedical literature":"الأدبيات الطبية الحيوية",
  "Open access research discovery":"اكتشاف الأبحاث مفتوحة الوصول",
  "Research discovery":"اكتشاف الأبحاث والمستودعات",
  "Open access journals":"دليل الدوريات المفتوحة",
  "Open access books":"كتب أكاديمية مفتوحة",
  "Book discovery":"اكتشاف الكتب",
  "Free textbooks":"كتب دراسية مجانية",
  "University course materials":"مواد تعليمية جامعية",
  "Open educational resources":"موارد تعليمية مفتوحة",
  "Open textbooks":"كتب تعليمية مفتوحة",
  "Academic open books":"كتب أكاديمية مفتوحة",
  "Research outputs and datasets":"مخرجات أبحاث ومجموعات بيانات",
  "Research data metadata":"بيانات وصفية للأبحاث والبيانات",
  "Development indicators":"مؤشرات التنمية",
  "Earth and space data":"بيانات الأرض والفضاء",
  "Researcher identifiers":"معرّفات الباحثين",
  "Linked knowledge graph":"رسم بياني للمعرفة المترابطة",
  "Cultural heritage":"التراث الثقافي",
  "Digital collections":"مجموعات رقمية",
  "Arab and Gulf heritage":"تراث عربي وخليجي",
  "Digitized collections":"مجموعات مرقمنة",
  "Open research preprints":"أبحاث أولية مفتوحة",
  "French and international open repository":"مستودع أبحاث فرنسي ودولي مفتوح",
  "Broad scholarly search":"بحث أكاديمي واسع",
  "AI-powered research discovery":"اكتشاف الأبحاث بمساعدة الذكاء الاصطناعي",
  "Academic web search":"بحث أكاديمي على الويب",
  "Digital library, manuscripts, and cultural heritage":"مكتبة رقمية ومخطوطات وتراث ثقافي",
  "Global library catalog":"فهرس مكتبات عالمي",
  "University courses":"مقررات جامعية",
  "Open university courses":"مقررات جامعية مفتوحة",
  "University courses and programs":"مقررات وبرامج جامعية",
  "Lectures and academic talks":"محاضرات وندوات أكاديمية",
  "Online courses from universities":"مقررات إلكترونية من جامعات",
  "Course discovery catalog":"فهرس لاكتشاف المقررات",
  "Free lessons and exercises":"دروس وتمارين مجانية",
  "Research organization registry":"سجل عالمي للمؤسسات البحثية والجامعات",
  "Digital collections from US libraries, archives, and museums":"مجموعات رقمية من مكتبات وأرشيفات ومتاحف الولايات المتحدة",
  "US archival records and collections":"سجلات ومجموعات الأرشيف الوطني الأمريكي",
  "UNESCO's public course catalog":"فهرس دورات اليونسكو المفتوح",
  "UNESCO documents and publications":"وثائق ومنشورات اليونسكو",
  "Free climate learning courses":"دورات مجانية للتعلم المناخي",
  "Excel learning tutorials":"دروس تعليمية لبرنامج Excel",
  "Free Excel tutorials":"دروس مجانية لبرنامج Excel",
  "Public-domain books; check local copyright status":"كتب ضمن الملكية العامة؛ تحقق من حالة الحقوق في بلدك",
  "Digitized collections from France's national library":"مجموعات مرقمنة من المكتبة الوطنية الفرنسية",
  "New York Public Library digital collections; rights vary":"مجموعات رقمية من مكتبة نيويورك العامة؛ تختلف الحقوق حسب المادة",
  "Free biomedical books and reports":"كتب وتقارير طبية حيوية مجانية",
  "Biodiversity and natural-history literature":"أدبيات التنوع الحيوي والتاريخ الطبيعي",
  "Free business courses":"دورات أعمال مجانية",
  "Free university management materials; video availability varies by course":"مواد جامعية مجانية في الإدارة؛ يختلف توفر الفيديو حسب المقرر",
  "Free business and management courses from The Open University":"دورات مجانية في الأعمال والإدارة من الجامعة المفتوحة",
  "Free courses from The Open University":"مقررات مجانية من الجامعة المفتوحة",
  "Free coding lessons and projects":"دروس ومشروعات برمجة مجانية",
  "Free technical learning paths":"مسارات تعلم تقنية مجانية",
  "Free technology and career learning":"تعلم مجاني للتقنية والمسارات المهنية",
  "Free networking and technology courses; catalog may redirect":"دورات مجانية في الشبكات والتقنية؛ قد يتغير رابط الفهرس",
  "Free data science micro-courses":"دورات قصيرة مجانية في علوم البيانات",
  "Free digital textbooks and lessons; terms vary by resource":"كتب ودروس رقمية مجانية؛ تختلف الشروط حسب المصدر",
  "Lessons and talks from educators and experts":"دروس ومحاضرات من معلمين وخبراء",
  "Free educational video courses":"دورات تعليمية مصورة مجانية",
  "Free English lessons by level":"دروس مجانية للغة الإنجليزية حسب المستوى",
};
const libraryDirectory=[
  {name:"Bibliotheca Alexandrina",url:"https://www.bibalex.org",search:"",fields:["history","literature","science","arts"],description:["Digital library, manuscripts, and cultural heritage","مكتبة رقمية ومخطوطات وتراث ثقافي"]},
  {name:"WorldCat",url:"https://search.worldcat.org/search?q=",search:"",fields:["all"],description:["Global library catalog and holdings","فهرس عالمي للمكتبات ومقتنياتها"]},
  {name:"Open Library",url:"https://openlibrary.org/search?q=",search:"",fields:["all"],description:["Books and editions from libraries worldwide","كتب وطبعات من مكتبات حول العالم"]},
  {name:"Google Books",url:"https://books.google.com/books?q=",search:"",fields:["all"],description:["Book discovery and bibliographic records","اكتشاف الكتب وبياناتها الببليوغرافية"]},
  {name:"Internet Archive",url:"https://archive.org/search?query=",search:"",fields:["all"],description:["Digitized books, media, and collections","كتب ووسائط ومجموعات مرقمنة"]},
  {name:"Library of Congress",url:"https://www.loc.gov/search/?q=",search:"",fields:["history","literature","arts","science"],description:["Books, maps, manuscripts, and digital collections","كتب وخرائط ومخطوطات ومجموعات رقمية"]},
  {name:"Europeana",url:"https://www.europeana.eu/en/search?query=",search:"",fields:["history","literature","arts"],description:["European cultural heritage collections","مجموعات التراث الثقافي الأوروبي"]},
  {name:"Qatar Digital Library",url:"https://www.qdl.qa/en/",search:"",fields:["history","literature","science"],description:["Arabian Gulf and Middle East archives","أرشيف الخليج العربي والشرق الأوسط"]},
  {name:"OAPEN",url:"https://library.oapen.org/search?query=",search:"",fields:["all"],description:["Peer-reviewed open access books","كتب أكاديمية مفتوحة الوصول ومحكّمة"]},
  {name:"DOAB",url:"https://directory.doabooks.org/",search:"",fields:["all"],description:["Directory of open access academic books","دليل الكتب الأكاديمية مفتوحة الوصول"]},
  {name:"Digital Public Library of America (DPLA)",url:"https://dp.la/search?q=",search:"",fields:["all"],description:["Search digital collections from US libraries, archives, and museums","ابحث في مجموعات رقمية من مكتبات وأرشيفات ومتاحف الولايات المتحدة"]},
  {name:"National Archives Catalog",url:"https://catalog.archives.gov/search?q=",search:"",fields:["history","literature","arts"],description:["US archival records, photographs, and historical collections","سجلات وصور ومجموعات تاريخية من الأرشيف الوطني الأمريكي"]},
  {name:"UNESCO Digital Library (UNESDOC)",url:"https://unesdoc.unesco.org/",search:"",fields:["all"],description:["UNESCO publications, reports, and education resources","منشورات وتقارير وموارد تعليمية من اليونسكو"]},
  {name:"Project Gutenberg",url:"https://www.gutenberg.org/ebooks/search/?query=",search:"",fields:["all"],description:["Public-domain ebooks; check copyright status in your country","كتب ضمن الملكية العامة؛ تحقق من حقوقها في بلدك"]},
  {name:"Gallica (Bibliothèque nationale de France)",url:"https://gallica.bnf.fr/",search:"",fields:["history","literature","arts"],description:["Digitized books, newspapers, maps, and cultural collections","كتب وصحف وخرائط ومجموعات ثقافية مرقمنة"]},
  {name:"New York Public Library Digital Collections",url:"https://digitalcollections.nypl.org/",search:"",fields:["history","literature","arts"],description:["Digitized research and cultural collections; item rights vary","مجموعات بحثية وثقافية مرقمنة؛ تختلف الحقوق حسب المادة"]},
  {name:"NCBI Bookshelf",url:"https://www.ncbi.nlm.nih.gov/books/",search:"",fields:["science"],description:["Free biomedical books, reports, and reference works","كتب وتقارير ومراجع طبية حيوية مجانية"]},
  {name:"Biodiversity Heritage Library",url:"https://www.biodiversitylibrary.org/",search:"",fields:["science","history"],description:["Digitized biodiversity and natural-history literature","أدبيات مرقمنة عن التنوع الحيوي والتاريخ الطبيعي"]}
];
const staticCopy={
  en:{
    "#search-form .sr":"Search knowledge","footer .wrap>a":"Open-source project on GitHub ↗",
    "#rooms .eyebrow":"LEARN TOGETHER","#rooms .section-head h2":"Research discussion rooms","#rooms .section-head p":"Discuss methods, ask questions, and share source-linked knowledge. Messages are public; do not post private information.",
    "#rooms .community-panel:first-of-type h3":"Open rooms","#active-room-title":"Choose a room","#message-form button":"Send message",
    "#submit-research .eyebrow":"COMMUNITY REVIEW","#submit-research h2":"Submit research for review","#submit-research .section-head p":"The metadata assistant checks completeness and duplicate identifiers. A human must approve each record; automated checks do not judge scientific quality.",
    "#submit-research button":"Send to review queue","#review-tools .eyebrow":"EDITOR WORKSPACE","#review-tools h2":"Human review queue","#review-tools .section-head p":"Moderator access uses a server-side secret. Never put that secret in site files or share it publicly.",
    "#review-auth-form button":"Load editor tools","#room-create-form button":"Create room"
  },
  ar:{
    "#search-form .sr":"ابحث في المعرفة","footer .wrap>a":"المشروع مفتوح المصدر على GitHub ↗",
    "#rooms .eyebrow":"نتعلّم معًا","#rooms .section-head h2":"غرف النقاش العلمي","#rooms .section-head p":"ناقشوا المناهج، واطرحوا الأسئلة، وشاركوا المعرفة المرتبطة بمصادرها. الرسائل عامة؛ لا تنشروا معلومات خاصة.",
    "#rooms .community-panel:first-of-type h3":"الغرف المفتوحة","#active-room-title":"اختر غرفة","#message-form button":"إرسال الرسالة",
    "#submit-research .eyebrow":"مراجعة المجتمع العلمي","#submit-research h2":"اقترح بحثًا للمراجعة","#submit-research .section-head p":"يتحقق مساعد البيانات الوصفية من اكتمال المعلومات والتكرار فقط. يجب أن يوافق إنسان على كل سجل؛ ولا تحكم الفحوص الآلية على جودة البحث.",
    "#submit-research button":"إرسال إلى قائمة المراجعة","#review-tools .eyebrow":"مساحة المحررين","#review-tools h2":"قائمة المراجعة البشرية","#review-tools .section-head p":"تُحمى صلاحيات المشرف بسرّ محفوظ على الخادم. لا تضع هذا السر في ملفات الموقع ولا تشاركه علنًا.",
    "#review-auth-form button":"فتح أدوات التحرير","#room-create-form button":"إنشاء غرفة"
    ,"#submit-research h2":"اقترح بحثًا للمراجعة","#submit-research .section-head p":"يتحقق المساعد من اكتمال البيانات والتكرار فقط. تعتمد كل نتيجة نهائيًا على مراجعة بشرية."
    ,"#submission-tracking h2":"تتبّع مساهمتك","#submission-tracking .section-head p":"استخدم المرجع الخاص الذي يظهر بعد الإرسال؛ لا يكشف بيانات مساهمين آخرين."
    ,"#review-tools h2":"قائمة المراجعة البشرية","#review-tools .section-head p":"صلاحيات المشرف محمية بسِر الخادم ولا يجب وضعه في ملفات الموقع."
    ,"#review-tools .source-review-section h3":"مقترحات المصادر المجانية","#review-tools .source-review-section p":"الفحوص الآلية للبيانات الوصفية فقط؛ ويجب تأكيد الإتاحة الحرة والربط القانوني."
    ,"#room-create-form [name=id]":"معرّف الغرفة","#room-create-form [name=title]":"عنوان الغرفة","#room-create-form [name=description]":"وصف الغرفة"
    ,"#track-resource-form button":"التحقق من حالة المصدر","#track-research-form button":"التحقق من حالة البحث"
    ,"#message-form [name=author]":"الاسم الظاهر","#message-form [name=body]":"رسالتك","#message-form button":"إرسال الرسالة"
    ,"#research-submit-form [name=title]":"عنوان البحث أو مجموعة البيانات","#research-submit-form [name=authors]":"المؤلفون","#research-submit-form [name=doi]":"معرّف DOI اختياري","#research-submit-form [name=source_url]":"رابط المصدر الأصلي","#research-submit-form [name=abstract]":"الملخص أو وصف موجز"
  },
  de:{
  },
  fr:{
  },
  es:{
  },
  it:{
  },
  tr:{
  },
  ur:{
  },
  hi:{
  },
  id:{
  },
  zh:{
  }
};
const fields=[
["🔬","All sciences","كل العلوم","science"],
["⚕️","Medicine & health","الطب والصحة","medicine health"],
["🏥","Surgery & clinical medicine","الجراحة والطب السريري","surgery"],
["⚛️","Physics","الفيزياء","physics"],
["☢️","Atomic & nuclear science","علوم الذرة والفيزياء النووية","atomic physics nuclear science"],
["🔭","Space & astronomy","الفضاء وعلم الفلك","space astronomy"],
["🧪","Chemistry","الكيمياء","chemistry"],
["🧬","Life sciences & biology","علوم الحياة والأحياء","life sciences biology"],
["📐","Mathematics & statistics","الرياضيات والإحصاء","mathematics statistics"],
["💻","Computer science & AI","علوم الحاسوب والذكاء الاصطناعي","computer science artificial intelligence"],
["🧠","Neuroscience & psychology","علوم الأعصاب وعلم النفس","neuroscience psychology"],
["💊","Pharmacy & pharmacology","الصيدلة وعلم الأدوية","pharmacy pharmacology"],
["🌍","Earth & geological sciences","علوم الأرض والجيولوجيا","earth sciences geology"],
["🌱","Climate & environment","المناخ والبيئة","climate environment"],
["⚙️","Engineering & technology","الهندسة والتكنولوجيا","engineering technology"],
["🔩","Materials science","علوم المواد","materials science"],
["🌾","Agriculture & food science","الزراعة وعلوم الغذاء","agriculture food science"],
["🐾","Veterinary science","الطب البيطري","veterinary science"],
["🩺","Public health","الصحة العامة","public health"],
["📊","Social sciences","العلوم الاجتماعية","social sciences"],
["⚖️","Law & society","القانون والمجتمع","law society"],
["📈","Economics & policy","الاقتصاد والسياسات","economics public policy"],
["📚","Education","التربية والتعليم","education"],
["🏛️","History & archaeology","التاريخ والآثار","history archaeology"],
["🎨","Arts & languages","الفنون واللغات","arts languages"]
];
Object.assign(dict.en,{freePathsTitle:"Free learning pathways",freePathsLead:"Guided routes made from freely accessible learning materials and original source links."});
Object.assign(dict.ar,{freePathsTitle:"مسارات تعلم مجانية",freePathsLead:"مسارات إرشادية من مواد تعليمية متاحة مجانًا وروابطها الأصلية."});
Object.assign(dict.ar,{
  memberEyebrow:"مساحة التعلم للأعضاء",
  memberTitle:"دخول المساحات التعليمية وحفظ التقدم",
  memberLead:"إنشاء حساب اختياري لا يطلب بريدًا إلكترونيًا ويستخدم اسمًا ظاهرًا وعبارة دخول. تحفظ الخطة والتقدم فقط.",
  memberName:"الاسم الظاهر",
  memberSecret:"عبارة الدخول",
  memberRegister:"إنشاء حساب وحفظ التقدم",
  memberLogin:"دخول",
  honorCountry:"الدولة",
  honorInstitution:"الجامعة أو المعهد",
  honorFilter:"عرض الشريط حسب الاختيار",
  honorAllCountries:"كل الدول",
  coachEyebrow:"مساعد التعلم الشخصي",
  coachTitle:"خطة وصولك إلى هدفك",
  coachLead:"اختر هدفًا ومستوى، وسينظم لك الوكيل مسارًا مجانيًا من مصادر أصلية.",
  coachGoal:"ما الهدف الذي تريد الوصول إليه؟",
  coachLevel:"مستوى البداية",
  coachBeginner:"مبتدئ",
  coachIntermediate:"متوسط",
  coachAdvanced:"متقدم",
  coachSubmit:"إنشاء مسار التعلم",
  smartLearningEyebrow:"اكتشف تعلمًا مجانيًا",
  smartLearningTitle:"تعلّم أي شيء. اكتشف كل شيء.",
  smartLearningLead:"ابحث في المعرفة العلمية والتقنية والثقافية؛ نرتب المجاني والمفتوح أولًا ونوضح ما كان مدفوعًا أو غير متحقق.",
  smartLearningSearchLabel:"موضوع التعلم",
  smartLearningSubmit:"اعثر على مسار مجاني",
  smartLearningLevel:"مستوى البداية",
  mainMenu:"القائمة",
  honorMenu:"تكريم العلماء",
  coachMenu:"مسار تعليمي مجاني",
  contributorsMenu:"المساهمون",
  honorStripTitle:"تكريم علماء العالم",
  honorStripStatus:"مسارات عالمية مباشرة من فهرس علمي مفتوح"
});
Object.assign(dict.en,{
  memberEyebrow:"MEMBER LEARNING SPACE",
  memberTitle:"Member learning and saved progress",
  memberLead:"Optional account using a display name and passphrase. It saves your plan and progress only.",
  memberName:"Display name",
  memberSecret:"Passphrase",
  memberRegister:"Create account and save progress",
  memberLogin:"Sign in",
  honorCountry:"Country",
  honorInstitution:"University or institute",
  honorFilter:"Filter the honors strip",
  honorAllCountries:"All countries",
  coachEyebrow:"PERSONAL LEARNING COACH",
  coachTitle:"Plan your route to a goal",
  coachLead:"Choose a goal and level to receive a free, source-linked learning route.",
  coachGoal:"What goal do you want to reach?",
  coachLevel:"Starting level",
  coachBeginner:"Beginner",
  coachIntermediate:"Intermediate",
  coachAdvanced:"Advanced",
  coachSubmit:"Create learning plan",
  smartLearningEyebrow:"Discover free learning",
  smartLearningTitle:"Learn anything. Explore everything.",
  smartLearningLead:"Search science, technology and culture; we prioritize free and open records and clearly mark paid or unverified access.",
  smartLearningSearchLabel:"Learning topic",
  smartLearningSubmit:"Find a free path",
  smartLearningLevel:"Starting level",
  mainMenu:"Menu",
  honorMenu:"Scientist tributes",
  coachMenu:"Free learning path",
  contributorsMenu:"Contributors",
  honorStripTitle:"Global tribute to scientists",
  honorStripStatus:"Global source-indexed profiles displayed continuously"
});
const freeLearningPaths=[
  {title:["Business foundations","أساسيات الأعمال"],links:[["Saylor Business Academy","https://www.saylor.org/academies/business/"],["MIT OpenCourseWare","https://ocw.mit.edu/search/?q=management"],["OpenLearn","https://www.open.edu/openlearn/money-business"]]},
  {title:["Core sciences","العلوم الأساسية"],links:[["Khan Academy","https://www.khanacademy.org/"],["OpenStax","https://openstax.org/"],["MIT OpenCourseWare","https://ocw.mit.edu/"]]},
  {title:["Excel and digital skills","Excel والمهارات الرقمية"],links:[["GCFGlobal Excel","https://edu.gcfglobal.org/en/excel/"],["Microsoft Learn","https://learn.microsoft.com/training/"],["freeCodeCamp","https://www.freecodecamp.org/learn/"]]},
  {title:["English learning","تعلم الإنجليزية"],links:[["BBC Learning English","https://www.bbc.co.uk/learningenglish"],["OpenLearn","https://www.open.edu/openlearn/"],["Khan Academy","https://www.khanacademy.org/"]]}
];
function renderFreeLearningPaths(){const container=$("#free-learning-paths");if(!container)return;container.innerHTML=freeLearningPaths.map(item=>'<article class="alternative-card"><h3>'+esc(state.lang==="ar"?item.title[1]:item.title[0])+'</h3><small>'+esc(state.lang==="ar"?"مواد مجانية من مصادرها الأصلية":"Free materials from original providers")+'</small><div class="alternative-links">'+item.links.map(link=>'<a href="'+esc(link[1])+'" target="_blank" rel="noopener noreferrer">'+esc(link[0])+' ↗</a>').join("")+'</div></article>').join("")}
function renderResources(){const types={research:"Research",book:"Books",course:"Courses",dataset:"Data",scholar:"People",heritage:"Heritage"},extra=state.communityResources.map(item=>[item.title,item.description,item.url,types[item.kind]||"Courses","community"]);$("#resource-grid").innerHTML=resources.concat(extra).map(r=>'<a class="resource" href="'+esc(r[2])+'" target="_blank" rel="noopener noreferrer"><b>'+esc(r[0])+'</b><span>'+esc(state.lang==="ar"?(resourceDescriptionsAr[r[1]]||r[1]):r[1])+'</span><small>'+esc(state.lang==="ar"?t(r[3].toLowerCase()):r[3])+'</small>'+(r[4]==="community"?'<small>'+esc(state.lang==="ar"?"مصدر راجعه البشر وتحققت إتاحته المجانية":"Human-reviewed; free access verified")+'</small>':"")+'</a>').join("")}
async function loadCommunityResources(){if(location.protocol==="file:")return;try{const data=await getJSON(new URL("/api/resources",location.origin));state.communityResources=(data.resources||[]).filter(item=>item&&typeof item.title==="string"&&typeof item.description==="string").map(item=>({title:item.title,url:safeHttpUrl(item.source_url),kind:item.kind,description:item.description})).filter(item=>item.url&&item.title.trim());renderResources()}catch(error){console.warn("LEARN FREE could not load community-reviewed resources.",error)}}
async function loadCatalogCoverage(){
if(location.protocol==="file:")return;
try{
const data=await getJSON(new URL("/api/catalog/coverage",location.origin));
const status=$("#directory-status");
if(status)status.textContent=state.lang==="ar"
?`الفهرس المصدرّي: ${Number(data.universities||0).toLocaleString("ar")} جامعة، ${Number(data.scholars||0).toLocaleString("ar")} عالمًا، ${Number(data.sources||0).toLocaleString("ar")} مصدرًا، و${Number(data.officialCatalogLinks||0).toLocaleString("ar")} رابطًا للكتالوجات الرسمية.`
:`Source-indexed catalog: ${Number(data.universities||0).toLocaleString("en")} institutions, ${Number(data.scholars||0).toLocaleString("en")} scholars, ${Number(data.sources||0).toLocaleString("en")} sources, and ${Number(data.officialCatalogLinks||0).toLocaleString("en")} official catalog links.`;
}catch(error){console.warn("LEARN FREE could not load catalog coverage.",error)}
}
async function loadGlobalSearchCoverage(){
if(location.protocol==="file:")return;
try{
const [benchmark,sync] = await Promise.all([
getJSON(new URL("/api/catalog/benchmark",location.origin)),
getJSON(new URL("/api/catalog/sync-status",location.origin))
]);
const status=$("#global-search-coverage");
if(status){
const cases=Array.isArray(benchmark.cases)?benchmark.cases.length:0;
const recent=Array.isArray(sync.runs)?sync.runs.slice(0,3):[];
status.textContent=state.lang==="ar"
?`تغطية قابلة للقياس: ${cases} مجموعة بحث أساسية؛ ${recent.length} مزامنة حديثة؛ لا يُعد النطاق اكتمالًا عالميًا كاملًا.`
:`Measurable coverage: ${cases} benchmark cases; ${recent.length} recent sync runs; this is not claimed global completeness.`;
}
}catch(error){console.warn("LEARN FREE could not load global search coverage.",error)}
}
async function loadAgentHighlights(country="",institution=""){
if(location.protocol==="file:")return;
const track=document.querySelector(".honor-strip-track");
if(!track)return;
try{
const endpoint=new URL("https://api.openalex.org/authors");
endpoint.searchParams.set("per-page","100");
endpoint.searchParams.set("sort","cited_by_count:desc");
endpoint.searchParams.set("cursor",state.honorCursor||"*");
endpoint.searchParams.set("select","id,display_name,orcid,works_count,cited_by_count,x_concepts,last_known_institutions");
endpoint.searchParams.set("mailto","rslnft6@gmail.com");
const data=await getJSON(endpoint);
const items=(data.results||[]).filter(author=>author.id).map(author=>{
const name=esc(cleanProviderText(author.display_name));
const content=name;
const url=safeHttpUrl(author.id);
return url?`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer" title="${esc(state.lang==="ar"?"افتح سجل العالم":"Open scientist profile")}">${content}</a>`:`<span>${content}</span>`;
});
track.insertAdjacentHTML("beforeend",[...new Set(items)].join(""));
track.dataset.duplicated="false";
state.honorCursor=cleanProviderText(data.meta?.next_cursor||"*");
const status=$("#honor-strip-status");
if(status){
const time=new Date().toLocaleTimeString(state.lang,{hour:"2-digit",minute:"2-digit"});
status.textContent=state.lang==="ar"?`تم تحميل فهرس عالمي مباشر · آخر تحديث ${time}`:`Global live source index loaded · last updated ${time}`;
}
}catch(error){
console.warn("LEARN FREE could not load the global honors strip.",error);
const status=$("#honor-strip-status");
if(status)status.textContent=state.lang==="ar"?"تعذر تحديث الشريط مؤقتًا؛ سنحاول مجددًا.":"The honors strip is temporarily unavailable; retrying.";
}
}
function renderStaticCopy(){Object.entries(staticCopy[state.lang]||staticCopy.en).forEach(([selector,text])=>{const node=$(selector);if(node)node.textContent=text});const labels={
  "#message-form label":state.lang==="ar"?["الاسم الظاهر","رسالتك"]:["Display name","Your message"],
  "#research-submit-form label":state.lang==="ar"?["عنوان البحث أو مجموعة البيانات","المؤلفون","معرّف DOI (اختياري)","رابط المصدر الأصلي","الملخص أو وصف موجز"]:["Paper or dataset title","Authors","DOI (optional)","Original source URL","Abstract or short description"],
  "#review-auth-form label":state.lang==="ar"?["رمز المشرف"]:["Moderator token"],
  "#room-create-form label":state.lang==="ar"?["معرّف الغرفة (أحرف صغيرة وشرطات)","عنوان الغرفة","وصف الغرفة"]:["Room ID (lowercase, hyphens)","Room title","Room description"]
};Object.entries(labels).forEach(([selector,texts])=>document.querySelectorAll(selector).forEach((label,index)=>{const textNode=label.firstChild;if(textNode&&index<texts.length)textNode.nodeValue=texts[index]}));const roomList=$("#room-list p");if(roomList)roomList.textContent=state.lang==="ar"?"جارٍ الاتصال بغرف النقاش المشتركة…":"Connecting to the shared rooms service…";const suggestionType=$("#suggest-form [name=type]");if(suggestionType)suggestionType.innerHTML=state.lang==="ar"?'<option value="research">بحث</option><option value="book">كتاب</option><option value="course">مقرر</option><option value="dataset">مجموعة بيانات</option><option value="scholar">باحث</option><option value="heritage">تراث</option>':'<option value="research">Research</option><option value="book">Book</option><option value="course">Course</option><option value="dataset">Dataset</option><option value="scholar">Scholar</option><option value="heritage">Heritage</option>'}
function renderInputCopy(){const placeholders={"#year":state.lang==="ar"?"مثال: 2020":"e.g. 2020","#research-submit-form [name=doi]":state.lang==="ar"?"10.xxxx/مثال":"10.xxxx/example","#research-submit-form [name=source_url]":state.lang==="ar"?"رابط HTTPS للمصدر الأصلي":"https://"};Object.entries(placeholders).forEach(([selector,value])=>{const input=$(selector);if(input)input.placeholder=value});if(!state.query)$("#status").textContent=state.lang==="ar"?"ابحث عبر فهارس الأبحاث والكتب والبيانات والمجموعات الثقافية.":"Search across research indexes, books, data, and cultural collections."}
function render(){document.documentElement.lang=state.lang;document.documentElement.dir=(state.lang==="ar"||state.lang==="ur")?"rtl":"ltr";document.querySelectorAll("[data-i]").forEach(el=>el.textContent=t(el.dataset.i));renderStaticCopy();renderInputCopy();const headline=$("#headline");if(headline)headline.innerHTML=t("headline");$("#lang").textContent=languageNames[state.lang]||t("lang");if(typeof $("#lang").setAttribute==="function"){$("#lang").setAttribute("title","Change language");$("#lang").setAttribute("aria-label","Change language")}const query=$("#query");if(query)query.placeholder=state.lang==="ar"?"ابحث بسؤال أو موضوع أو مؤلف أو DOI أو كتاب أو مؤسسة…":localeCopy[state.lang]?.search||"Search a question, topic, author, DOI, book or institution…";
const honorTrack=document.querySelector(".honor-strip-track");if(honorTrack&&honorTrack.dataset.duplicated!=="true"&&honorTrack.children.length){const items=[...honorTrack.children].map(item=>item.cloneNode(true));honorTrack.append(...items);honorTrack.dataset.duplicated="true"}
$("#field-grid").innerHTML=fields.map(f=>'<button class="field-card" data-query="'+esc(f[3]||f[1])+'"><span>'+f[0]+'</span><b>'+esc(state.lang==="ar"?f[2]:f[1])+'</b><small>'+ (state.lang==="ar"?"استكشف":"Explore") +'</small></button>').join("");
renderResources();
renderFreeLearningPaths();
const selectedType=$("#type").value||"all";$("#type").innerHTML=[["all",t("all")],["research",t("research")],["books",t("books")],["courses",t("courses")],["universities",t("universities")],["data",t("data")],["people",t("people")],["heritage",t("heritage")]].map(x=>'<option value="'+x[0]+'">'+x[1]+'</option>').join("");$("#type").value=selectedType;const directoryKind=$("#directory-kind");if(directoryKind){const value=directoryKind.value||"scientists";directoryKind.innerHTML=state.lang==="ar"?'<option value="scientists">علماء وباحثون وأكاديميون</option><option value="universities">جامعات ومعاهد</option><option value="libraries">مكتبات ومجموعات</option>':'<option value="scientists">Scientists, researchers, and academics</option><option value="universities">Universities and institutes</option><option value="libraries">Libraries and collections</option>';directoryKind.value=value}const directoryField=$("#directory-field");if(directoryField){const value=directoryField.value||"all";directoryField.innerHTML='<option value="all">'+t("allFields")+'</option>'+fields.map(field=>'<option value="'+esc(field[1])+'">'+esc(state.lang==="ar"?field[2]:field[1])+'</option>').join("");directoryField.value=value}const directoryQuery=$("#directory-query");if(directoryQuery)directoryQuery.placeholder=state.lang==="ar"?"مثال: ابن الهيثم، الفلك، القاهرة":"e.g. Ibn al-Haytham, astronomy, Cairo";const nav=$("#nav");if(nav&&!nav.querySelector('a[href="#directory"]')){const link=document.createElement("a");link.href="#directory";link.dataset.i="directoryNav";link.textContent=t("directoryNav");nav.append(link)}
}
async function getJSON(url){const c=new AbortController(),timer=setTimeout(()=>c.abort(),10000);try{const r=await fetch(url,{signal:c.signal,headers:{Accept:"application/json"}});if(!r.ok)throw Error("HTTP "+r.status);return await r.json()}finally{clearTimeout(timer)}}
function record(x,provider,type){const doi=cleanProviderText(x.doi||x.DOI||""),title=cleanProviderText(Array.isArray(x.title)?x.title[0]:x.title),rawUrl=x.openUrl||(doi?"https://doi.org/"+String(doi).replace(/^https?:\/\/(dx\.)?doi\.org\//,""):(x.url||x.URL||x.id||""));const url=safeHttpUrl(rawUrl);const authors=cleanProviderText(x.authorString||x.authors||((x.author||[]).map(a=>a.family?(a.given||"")+" "+a.family:a.name).join(", ")));const year=x.publication_year||x.firstPublicationDate?.slice(0,4)||x.published?.["date-parts"]?.[0]?.[0]||x.first_publish_year||"";const abstract=cleanProviderText(x.abstract||x.description||"");const citations=Math.max(0,Number(x.cited_by_count||x["is-referenced-by-count"]||x.citationCount||0));return{id:String(doi||x.pmid||x.id||url||title),title:cleanProviderText(title||x.display_name||x.name||"Untitled record"),authors,year,abstract,url,provider,type,citations,open:!!(x.open_access?.is_oa||x.is_oa||x.isOpenAccess==="Y"||x.best_oa_location?.landing_page_url),doi}}
async function searchOpenAlex(q){const u=new URL("https://api.openalex.org/works");u.searchParams.set("search",q);u.searchParams.set("per-page","25");u.searchParams.set("sort","relevance_score:desc");u.searchParams.set("select","id,doi,title,publication_year,authorships,open_access,best_oa_location,cited_by_count");const d=await getJSON(u);return(d.results||[]).map(x=>record({...x,authors:(x.authorships||[]).map(a=>a.author?.display_name).filter(Boolean).slice(0,5).join(", "),openUrl:x.best_oa_location?.landing_page_url||x.best_oa_location?.pdf_url||x.doi||x.id},"OpenAlex","research"))}
async function searchOpenAlexBooks(q){const u=new URL("https://api.openalex.org/works");u.searchParams.set("search",q);u.searchParams.set("filter","type:book");u.searchParams.set("per-page","15");u.searchParams.set("select","id,doi,title,publication_year,authorships,open_access,best_oa_location");const d=await getJSON(u);return(d.results||[]).map(x=>record({...x,authors:(x.authorships||[]).map(a=>a.author?.display_name).filter(Boolean).slice(0,5).join(", "),openUrl:x.best_oa_location?.landing_page_url||x.best_oa_location?.pdf_url||x.doi||x.id},"OpenAlex books","books"))}
function openAlexAuthorRecords(results){return(results||[]).map(x=>{const fields=(x.x_concepts||[]).slice(0,4).map(item=>item.display_name).filter(Boolean),institutions=(x.last_known_institutions||[]).map(item=>item.display_name).filter(Boolean).slice(0,2),description=[fields.length?`${state.lang==="ar"?"مجالات البحث":"Research areas"}: ${fields.join(", ")}`:"",institutions.length?`${state.lang==="ar"?"الانتماء":"Affiliation"}: ${institutions.join(", ")}`:"",x.orcid?`ORCID: ${x.orcid}`:"",state.lang==="ar"?"مؤشرات ببليومترية وصفية وليست تقييمًا للجودة أو الإنجاز.":"Bibliometric indicators are descriptive, not a quality or achievement score."].filter(Boolean).join(" · ");return record({id:x.id,title:x.display_name,authors:`${Number(x.works_count||0).toLocaleString(state.lang)} ${state.lang==="ar"?"عملًا":"works"} · ${Number(x.cited_by_count||0).toLocaleString(state.lang)} ${state.lang==="ar"?"استشهادًا":"citations"}`,description,url:x.orcid||x.id},"OpenAlex researcher profiles","people")})}
async function searchOpenAlexAuthorPage(q,institutionId,cursor="*"){const u=new URL("https://api.openalex.org/authors");if(q)u.searchParams.set("search",q);if(institutionId)u.searchParams.set("filter",`last_known_institutions.id:${institutionId}`);u.searchParams.set("per-page","15");u.searchParams.set("cursor",cursor);u.searchParams.set("select","id,display_name,orcid,works_count,cited_by_count,x_concepts,last_known_institutions");const d=await getJSON(u);return{items:openAlexAuthorRecords(d.results),nextCursor:d.meta?.next_cursor||"",totalCount:Number.isFinite(d.meta?.count)?d.meta.count:0}}
async function searchOpenAlexAuthors(q,institutionId){const page=await searchOpenAlexAuthorPage(q,institutionId);return page.items}
async function searchOpenAlexInstitutions(q){const u=new URL("https://api.openalex.org/institutions");u.searchParams.set("search",q);u.searchParams.set("per-page","15");u.searchParams.set("select","id,display_name,country_code,type,homepage_url,works_count");const d=await getJSON(u);return(d.results||[]).map(x=>record({id:x.id,title:x.display_name,authors:[x.country_code,x.type].filter(Boolean).join(" · "),description:`${Number(x.works_count||0).toLocaleString(state.lang)} ${state.lang==="ar"?"عمل بحثي مرتبط":"linked research works"}`,url:x.homepage_url||x.id},"OpenAlex institutions","universities"))}
async function searchOpenAlexInstitutionPage(q,cursor="*"){const u=new URL("https://api.openalex.org/institutions");u.searchParams.set("filter","type:education");if(q)u.searchParams.set("search",q);else u.searchParams.set("sort","works_count:desc");u.searchParams.set("per-page","25");u.searchParams.set("cursor",cursor);u.searchParams.set("select","id,display_name,country_code,type,homepage_url,works_count");const d=await getJSON(u);return{items:(d.results||[]).map(x=>record({id:x.id,title:x.display_name,authors:[x.country_code,x.type].filter(Boolean).join(" · "),description:`${Number(x.works_count||0).toLocaleString(state.lang)} ${state.lang==="ar"?"عمل بحثي مرتبط":"linked research works"}`,url:x.homepage_url||x.id},"OpenAlex institutions","universities")),nextCursor:d.meta?.next_cursor||"",totalCount:Number.isFinite(d.meta?.count)?d.meta.count:0}}
async function searchCrossref(q){const u=new URL("https://api.crossref.org/works");u.searchParams.set("query",q);u.searchParams.set("rows","20");const d=await getJSON(u);return(d.message?.items||[]).map(x=>record(x,"Crossref","research"))}
async function searchEurope(q){const u=new URL("https://www.ebi.ac.uk/europepmc/webservices/rest/search");u.searchParams.set("query",q);u.searchParams.set("format","json");u.searchParams.set("pageSize","20");u.searchParams.set("resultType","core");const d=await getJSON(u);return(d.resultList?.result||[]).map(x=>record({...x,url:x.doi?"https://doi.org/"+x.doi:"https://europepmc.org/article/MED/"+x.pmid,authors:x.authorString},"Europe PMC","research"))}
async function searchPubMed(q){const searchUrl=new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi");searchUrl.searchParams.set("db","pubmed");searchUrl.searchParams.set("term",q);searchUrl.searchParams.set("retmode","json");searchUrl.searchParams.set("retmax","15");const searchData=await getJSON(searchUrl),ids=searchData.esearchresult?.idlist||[];if(!ids.length)return[];const summaryUrl=new URL("https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi");summaryUrl.searchParams.set("db","pubmed");summaryUrl.searchParams.set("id",ids.join(","));summaryUrl.searchParams.set("retmode","json");const summary=await getJSON(summaryUrl);return ids.map(id=>summary.result?.[id]).filter(Boolean).map(x=>{const doi=x.articleids?.find(item=>item.idtype==="doi")?.value||"";return record({id:x.uid,pmid:x.uid,doi,title:x.title,authors:(x.authors||[]).map(author=>author.name).join(", "),year:x.pubdate?.match(/\b(?:19|20)\d{2}\b/)?.[0],url:"https://pubmed.ncbi.nlm.nih.gov/"+x.uid+"/"},"PubMed","research")})}
function nestedText(value){if(typeof value==="string"||typeof value==="number")return String(value);if(Array.isArray(value))return value.map(nestedText).find(Boolean)||"";if(value&&typeof value==="object")return nestedText(value.$??value.value??value["#text"]??value.title??value.name);return""}
async function searchOpenAIRE(q){const u=new URL("https://api.openaire.eu/search/publications");u.searchParams.set("title",q);u.searchParams.set("format","json");u.searchParams.set("size","15");const data=await getJSON(u),items=data.response?.results?.result||[];return(Array.isArray(items)?items:[items]).map(item=>{const result=item.metadata?.["oaf:entity"]?.["oaf:result"]||item.metadata?.result||item.metadata||{},title=nestedText(result.title),pids=result.pid||result["oaf:pid"]||[],pidList=Array.isArray(pids)?pids:[pids],doiEntry=pidList.find(value=>String(value?.["@classid"]||value?.classid||"").toLowerCase()==="doi")||pidList.find(value=>nestedText(value).toLowerCase().startsWith("doi:")),doi=nestedText(doiEntry).replace(/^doi:\s*/i,""),authors=result.creator||result["oaf:creator"]||[],authorList=Array.isArray(authors)?authors:[authors],year=nestedText(result.dateofacceptance||result.dateofcollection||result.dateofacceptance);return record({title,doi,authors:authorList.map(nestedText).filter(Boolean).slice(0,5).join(", "),year:year.match(/\b(?:19|20)\d{2}\b/)?.[0],url:doi?"https://doi.org/"+doi:(item.id||"https://explore.openaire.eu/search/publication")},"OpenAIRE","research")}).filter(item=>item.title)}
async function searchBooks(q){const u=new URL("https://openlibrary.org/search.json");u.searchParams.set("q",q);u.searchParams.set("limit","20");u.searchParams.set("fields","key,title,author_name,first_publish_year,subject");const d=await getJSON(u);return(d.docs||[]).map(x=>record({id:x.key,title:x.title,authors:(x.author_name||[]).join(", "),year:x.first_publish_year,url:"https://openlibrary.org"+x.key,description:(x.subject||[]).slice(0,6).join(", ")},"Open Library","books"))}
async function searchInternetArchive(q){const u=new URL("https://archive.org/advancedsearch.php");u.searchParams.set("q",q);["identifier","title","creator","date","description","mediatype"].forEach(field=>u.searchParams.append("fl[]",field));u.searchParams.set("rows","15");u.searchParams.set("output","json");const d=await getJSON(u);return(d.response?.docs||[]).map(x=>record({id:x.identifier,title:x.title,authors:Array.isArray(x.creator)?x.creator.slice(0,5).join(", "):x.creator,year:String(x.date||"").match(/\b(?:19|20)\d{2}\b/)?.[0],url:"https://archive.org/details/"+encodeURIComponent(x.identifier||""),description:x.description},"Internet Archive",x.mediatype==="texts"?"books":"heritage"))}
async function searchHAL(q){const u=new URL("https://api.archives-ouvertes.fr/search/");u.searchParams.set("q",q);u.searchParams.set("fl","title_s,authFullName_s,producedDateY_i,uri_s,abstract_s,doiId_s");u.searchParams.set("rows","15");u.searchParams.set("wt","json");const d=await getJSON(u);return(d.response?.docs||[]).map(x=>record({id:x.uri_s,title:Array.isArray(x.title_s)?x.title_s[0]:x.title_s,authors:Array.isArray(x.authFullName_s)?x.authFullName_s.slice(0,5).join(", "):x.authFullName_s,year:x.producedDateY_i,url:x.uri_s,doi:Array.isArray(x.doiId_s)?x.doiId_s[0]:x.doiId_s,description:Array.isArray(x.abstract_s)?x.abstract_s[0]:x.abstract_s},"HAL","research"))}
async function searchArxiv(q){const u=new URL("/api/search/arxiv",location.origin);u.searchParams.set("q",q);const d=await getJSON(u);return(d.results||[]).map(x=>record(x,"arXiv","research"))}
async function searchDataCite(q){const u=new URL("https://api.datacite.org/dois");u.searchParams.set("query",q);u.searchParams.set("page[size]","15");const d=await getJSON(u);return(d.data||[]).map(x=>record({id:x.id,doi:x.attributes?.doi,title:x.attributes?.titles?.[0]?.title,authors:(x.attributes?.creators||[]).map(a=>a.name).slice(0,5).join(", "),year:x.attributes?.publicationYear,url:x.attributes?.url||"https://doi.org/"+x.id,description:x.attributes?.descriptions?.[0]?.description},"DataCite","data"))}
async function searchZenodo(q){const u=new URL("https://zenodo.org/api/records");u.searchParams.set("q",q);u.searchParams.set("size","15");const d=await getJSON(u);return(d.hits?.hits||[]).map(x=>record({id:x.id,title:x.metadata?.title,authors:(x.metadata?.creators||[]).map(a=>a.name).slice(0,5).join(", "),year:x.metadata?.publication_date?.slice(0,4),url:x.links?.html||"https://zenodo.org/records/"+x.id,description:x.metadata?.description},"Zenodo","data"))}
async function searchWikidata(q){const u=new URL("https://www.wikidata.org/w/api.php");u.searchParams.set("action","wbsearchentities");u.searchParams.set("search",q);u.searchParams.set("language",state.lang);u.searchParams.set("uselang",state.lang);u.searchParams.set("format","json");u.searchParams.set("origin","*");const d=await getJSON(u);return(d.search||[]).map(x=>record({id:x.id,title:x.label,description:x.description,url:x.concepturi},"Wikidata","people"))}
async function searchCommunity(q){const u=new URL("/api/library",location.origin);u.searchParams.set("q",q);const data=await getJSON(u);return(data.results||[]).map(x=>record({id:x.id,title:x.title,doi:x.doi,authors:x.authors,url:x.source_url,description:x.abstract,year:x.reviewed_at?.slice(0,4)},"LEARN FREE reviewed community records","research"))}
function renderProviderLinks(query,type){const q=encodeURIComponent(query),catalogs={research:[["Google Scholar","https://scholar.google.com/scholar?q="],["Semantic Scholar","https://www.semanticscholar.org/search?q="],["CORE","https://core.ac.uk/search?q="],["BASE","https://www.base-search.net/Search/Results?lookfor="],["arXiv","https://arxiv.org/search/?query="],["HAL","https://hal.science/search/index/?q="]],books:[["Open Library","https://openlibrary.org/search?q="],["Internet Archive","https://archive.org/search?query="],["Bibliotheca Alexandrina","https://www.bibalex.org/"],["Digital Public Library of America","https://dp.la/search?q="]],courses:[["MIT OpenCourseWare","https://ocw.mit.edu/search/?q="],["OpenStax","https://openstax.org/search?query="],["OER Commons","https://oercommons.org/search?f.search="]],universities:[["OpenAlex institutions","https://openalex.org/institutions?search="],["ROR registry","https://ror.org/search?query="],["Wikidata","https://www.wikidata.org/w/index.php?search="],["Harvard University","https://www.harvard.edu/"],["University of Oxford","https://www.ox.ac.uk/"],["University of Cambridge","https://www.cam.ac.uk/"]],data:[["Zenodo","https://zenodo.org/search?q="],["NASA Open Data","https://data.nasa.gov/search?query="],["World Bank Data","https://data.worldbank.org/"]],people:[["Wikidata","https://www.wikidata.org/w/index.php?search="],["ORCID","https://orcid.org/orcid-search/search?searchQuery="],["Google Scholar","https://scholar.google.com/scholar?q="]],heritage:[["Library of Congress","https://www.loc.gov/search/?q="],["Europeana","https://www.europeana.eu/en/search?query="],["Internet Archive","https://archive.org/search?query="],["Bibliotheca Alexandrina","https://www.bibalex.org/"],["Qatar Digital Library","https://www.qdl.qa/en/"],["National Archives Catalog","https://catalog.archives.gov/search?q="]]},groups=type==="all"?Object.keys(catalogs):[type],title=state.lang==="ar"?"تابع البحث مباشرة في الفهارس والمنصات":"Continue searching directly across catalogs and platforms",note=state.lang==="ar"?"الروابط التالية تفتح بحث المصدر نفسه؛ النتائج لا تُدمج في القائمة أعلاه.":"These links open the source's own search; results are not merged into the list above.";return`<aside class="provider-links"><h3>${title}</h3><p>${note}</p>${groups.map(group=>`<section><b>${esc(t(group))}</b><div>${(catalogs[group]||[]).map(([name,url])=>`<a href="${esc(url+q)}" target="_blank" rel="noopener noreferrer">${esc(name)} ↗</a>`).join("")}</div></section>`).join("")}</aside>`}
function renderDirectoryCards(items,append=false){if(!items.length&&!append){$("#directory-results").innerHTML=`<div class="empty">${state.lang==="ar"?"لا توجد نتائج مطابقة؛ جرّب اسمًا أو مجالًا آخر.":"No matching records; try another name or field."}</div>`;return}const cards=items.map(item=>`<article class="directory-card"><span>${esc(item.provider)} · ${esc(item.type)}</span><h3><a href="${esc(item.url)}" target="_blank" rel="noopener noreferrer">${esc(item.title)}</a></h3>${item.authors?`<p>${esc(item.authors)}</p>`:""}${item.abstract?`<p>${esc(item.abstract)}</p>`:""}</article>`).join("");$("#directory-results").innerHTML=(append?$("#directory-results").innerHTML:"")+cards}
function renderLibraryDirectory(query,field){const term=query||field,fieldKey=field.toLowerCase(),items=libraryDirectory.filter(item=>field==="all"||item.fields.includes("all")||item.fields.some(topic=>fieldKey.includes(topic))).map(item=>{const href=item.url.endsWith("=")?item.url+encodeURIComponent(term):item.url;return`<article class="directory-card"><span>${state.lang==="ar"?"مكتبة وفهرس":"Library and catalog"}</span><h3><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${esc(item.name)}</a></h3><p>${esc(item.description[state.lang==="ar"?1:0])}</p><a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${state.lang==="ar"?"ابحث في الفهرس ↗":"Search this catalog ↗"}</a></article>`}).join("");$("#directory-results").innerHTML=items||`<div class="empty">${state.lang==="ar"?"لا توجد مكتبات مطابقة لهذا المجال.":"No libraries match this field."}</div>`;return libraryDirectory.filter(item=>field==="all"||item.fields.includes("all")||item.fields.some(topic=>fieldKey.includes(topic))).length}
async function searchDirectory(event){
event.preventDefault();
const kind=$("#directory-kind").value,field=$("#directory-field").value,keyword=$("#directory-query").value.trim(),institutionQuery=kind==="scientists"?$("#directory-institution").value.trim():"",fieldTerm=field==="all"?"":field,query=[keyword,fieldTerm].filter(Boolean).join(" "),searchId=++state.directorySearchId;
state.directoryCursor="";state.directoryInstitutionQuery="";state.directoryInstitutionCount=0;state.directoryTotalCount=0;state.directoryPageType="";state.directoryResearcherQuery="";state.directoryAffiliationId="";state.directoryLoading=false;const loadMore=$("#directory-load-more");if(loadMore){loadMore.hidden=true;loadMore.disabled=false}
if(kind==="libraries"){const count=renderLibraryDirectory(keyword,field);$("#directory-status").textContent=state.lang==="ar"?`يعرض الدليل ${count} مكتبة وفهرسًا؛ اضغط على أي اسم للبحث في مصدره.`:`Showing ${count} libraries and catalogs; select a provider to search its collection.`;return}
if(!query&&!institutionQuery&&kind!=="universities"){$("#directory-status").textContent=state.lang==="ar"?"اكتب اسمًا أو اختر مجالًا علميًا أولًا.":"Enter a name or choose a scientific field first.";$("#directory-results").replaceChildren();return}
$("#directory-status").textContent=state.lang==="ar"?"جارٍ البحث في ملفات المؤسسات والباحثين…":"Searching institution and researcher records…";
try{
let data,scope="";
if(kind==="universities"){
const page=await searchOpenAlexInstitutionPage(query);if(searchId!==state.directorySearchId)return;
data=page.items;state.directoryCursor=page.nextCursor;state.directoryInstitutionQuery=query;state.directoryInstitutionCount=data.length;state.directoryTotalCount=page.totalCount;state.directoryPageType="institutions";if(loadMore)loadMore.hidden=!state.directoryCursor;
scope=query?(state.lang==="ar"?" المطابقة لعبارة البحث":" matching your search"):(state.lang==="ar"?" من فهرس المؤسسات التعليمية في OpenAlex":" in OpenAlex's education-institution index");
}else if(kind==="scientists"&&institutionQuery){
const institutions=await searchOpenAlexInstitutions(institutionQuery);if(searchId!==state.directorySearchId)return;
if(!institutions.length)throw new Error(state.lang==="ar"?"لم يُعثر على جامعة أو مؤسسة مطابقة.":"No matching university or institute was found.");
const selected=institutions.find(item=>item.title.trim().toLocaleLowerCase()===institutionQuery.toLocaleLowerCase())||institutions[0],institutionId=selected.id.match(/\/(I\d+)$/)?.[1];
if(!institutionId)throw new Error(state.lang==="ar"?"تعذر تحديد معرّف المؤسسة في الفهرس.":"Could not resolve the institution ID from the index.");
const page=await searchOpenAlexAuthorPage(query,institutionId);if(searchId!==state.directorySearchId)return;
data=page.items;state.directoryCursor=page.nextCursor;state.directoryResearcherQuery=query;state.directoryAffiliationId=institutionId;state.directoryInstitutionCount=data.length;state.directoryTotalCount=page.totalCount;state.directoryPageType="researchers";if(loadMore)loadMore.hidden=!state.directoryCursor;
scope=state.lang==="ar"?` في ${selected.title} (أقرب تطابق في OpenAlex)`:` at ${selected.title} (closest OpenAlex match)`;
}else{
const settled=kind==="scientists"?await Promise.allSettled([searchOpenAlexAuthors(query),searchWikidata(query)]):await Promise.allSettled([searchOpenAlexInstitutions(query)]);if(searchId!==state.directorySearchId)return;
data=settled.filter(item=>item.status==="fulfilled").flatMap(item=>item.value);
if(!data.length)throw settled.find(item=>item.status==="rejected")?.reason||new Error("No records returned.");
}
if(!data.length)throw new Error(state.lang==="ar"?"لا توجد نتائج لهذا البحث.":"No records matched this search.");
renderDirectoryCards(data);$("#directory-status").textContent=kind==="universities"?(state.lang==="ar"?`يعرض الدليل ${data.length} من ${state.directoryTotalCount.toLocaleString(state.lang)} مؤسسة تعليمية مفهرسة في OpenAlex${scope}؛ تابع الصفحات المتاحة.`:`Showing ${data.length} of ${state.directoryTotalCount.toLocaleString(state.lang)} education institutions indexed in OpenAlex${scope}; continue through the available pages.`):state.directoryPageType==="researchers"?(state.lang==="ar"?`عُثر على ${data.length} من ${state.directoryTotalCount.toLocaleString(state.lang)} ملف باحث مفهرس في OpenAlex${scope}؛ تحقق من الانتساب في صفحة المصدر.`:`Found ${data.length} of ${state.directoryTotalCount.toLocaleString(state.lang)} researcher profiles indexed in OpenAlex${scope}; verify affiliations on the source profiles.`):(state.lang==="ar"?`عُثر على ${data.length} سجل${scope}؛ تحقق من الانتساب في صفحة المصدر.`:`Found ${data.length} records${scope}; verify affiliations on the source profiles.`);
}catch(error){if(searchId!==state.directorySearchId)return;$("#directory-results").replaceChildren();$("#directory-status").textContent=state.lang==="ar"?`تعذّر تحميل الدليل: ${error.message}`:`Could not load directory: ${error.message}`}
}
async function loadMoreDirectoryRecords(){const loadMore=$("#directory-load-more"),cursor=state.directoryCursor,searchId=state.directorySearchId;if(!loadMore||!cursor||state.directoryLoading)return;state.directoryLoading=true;loadMore.disabled=true;const researchers=state.directoryPageType==="researchers";$("#directory-status").textContent=state.lang==="ar"?(researchers?"جارٍ تحميل صفحة أخرى من ملفات الباحثين…":"جارٍ تحميل صفحة أخرى من فهرس المؤسسات…"):(researchers?"Loading another page of researcher profiles…":"Loading another page of institutions…");try{const page=researchers?await searchOpenAlexAuthorPage(state.directoryResearcherQuery,state.directoryAffiliationId,cursor):await searchOpenAlexInstitutionPage(state.directoryInstitutionQuery,cursor);if(searchId!==state.directorySearchId)return;state.directoryInstitutionCount+=page.items.length;state.directoryCursor=page.nextCursor;renderDirectoryCards(page.items,true);loadMore.hidden=!state.directoryCursor;$("#directory-status").textContent=state.lang==="ar"?`عُرض ${state.directoryInstitutionCount} من ${state.directoryTotalCount.toLocaleString(state.lang)} سجلًا في OpenAlex حتى الآن؛ يمكن متابعة الصفحات المتاحة.`:`Showing ${state.directoryInstitutionCount} of ${state.directoryTotalCount.toLocaleString(state.lang)} OpenAlex records so far; continue through available pages.`}catch(error){if(searchId!==state.directorySearchId)return;$("#directory-status").textContent=state.lang==="ar"?`تعذّر تحميل الصفحة التالية: ${error.message}`:`Could not load the next page: ${error.message}`}finally{if(searchId===state.directorySearchId){state.directoryLoading=false;loadMore.disabled=false}}}
function expandSearchQuery(query){
const text=normalizeSearchText(query);
const scientificAliases={
"astronomy":["astronomy","astronomical","فلك","علوم الفلك","space"],
"geology":["geology","جيولوجيا","earth science","علوم الأرض"],
"nuclear":["nuclear","نووي","atomic","ذري"],
"surgery":["surgery","جراحة","operative"],
"philosophy":["philosophy","فلسفة","ethics","أخلاق"],
"law":["law","قانون","constitutional","international law"],
"linguistics":["linguistics","لسانيات","language science"],
"psychology":["psychology","علم النفس","cognitive"],
"economics":["economics","economy","اقتصاد","تمويل"],
"education":["education","تعليم","pedagogy","تربية"]
};
const aliases={
"computer science":["computer science","computing","برمجة","برمج","حاسوب","ذكاء اصطناعي"],
"physics":["physics","فيزياء","quantum","mechanics"],
"mathematics":["mathematics","رياضيات","algebra","calculus"],
"medicine":["medicine","medical","طب","صحة"],
"biology":["biology","أحياء","life sciences"],
"chemistry":["chemistry","كيمياء"],
"artificial intelligence":["artificial intelligence","machine learning","ai","ذكاء اصطناعي","تعلم الآلة"],
"business":["business","management","أعمال","إدارة","ريادة"]
};
const combinedAliases={...aliases,...scientificAliases};
for(const [english,terms] of Object.entries(combinedAliases)){
if(terms.some(term=>text.includes(normalizeSearchText(term))))return `${query} ${english}`;
}
return query;
}
function resultRelevance(result){const query=normalizeSearchText(expandSearchQuery(state.query));if(!query)return 0;const terms=query.split(" ").filter(term=>term.length>1),title=normalizeSearchText(result.title),authors=normalizeSearchText(result.authors),abstract=normalizeSearchText(result.abstract);let score=title.includes(query)?18:0;for(const term of terms){score+=title.includes(term)?5:authors.includes(term)?3:abstract.includes(term)?2:0}if(result.doi)score+=3;if(result.open)score+=4;if(result.provider==="OpenAlex")score+=2;if(result.provider==="PubMed"||result.provider==="Europe PMC")score+=3;score+=Math.min(8,Math.log10(Number(result.citations||0)+1)*2);return score}
function compareRankedResults(a,b){return resultRelevance(b)-resultRelevance(a)||Number(b.open)-Number(a.open)||Number(Boolean(b.doi))-Number(Boolean(a.doi))||Number(b.year||0)-Number(a.year||0)||Number(b.citations||0)-Number(a.citations||0)}
async function loadPopularSearches(){
const container=$("#popular-searches");
if(!container||location.protocol==="file:")return;
try{
const data=await getJSON(new URL(`/api/search/popular?lang=${encodeURIComponent(state.lang)}`,location.origin));
const terms=(data.terms||[]).slice(0,12);
container.innerHTML=terms.length
?`<b>${state.lang==="ar"?"الأكثر بحثًا":"Most searched"}:</b>`+terms.map(item=>`<button type="button" data-popular-query="${esc(item.term)}">${esc(item.term)}</button>`).join("")
:`<b>${state.lang==="ar"?"ابدأ بأول بحث علمي":"Start with a scientific search"}</b>`;
}catch(error){container.replaceChildren()}
}
async function searchLearningSources(query){
  const fallback=[["Khan Academy","https://www.khanacademy.org/search?page_search_query=","course"],["MIT OpenCourseWare","https://ocw.mit.edu/search/?q=","video"],["OpenStax","https://openstax.org/search?query=","text"],["TED-Ed","https://ed.ted.com/search?qs=","video"],["freeCodeCamp","https://www.freecodecamp.org/search/?query=","video"],["GCFGlobal","https://edu.gcfglobal.org/en/search/?q=","video"],["Microsoft Learn","https://learn.microsoft.com/search/?terms=","course"],["BBC Learning English","https://www.bbc.co.uk/learningenglish/search?q=","video"]];
  let matches=[];
  if(location.protocol!=="file:"){
    try{
      const endpoint=new URL("/api/learning/search",location.origin);
      endpoint.searchParams.set("q",query);
      endpoint.searchParams.set("lang",state.lang);
      const data=await getJSON(endpoint);
      matches=(data.matches||[]).map(item=>[item.name,item.url,item.format]);
    }catch(error){console.warn("LEARN FREE could not load the learning-source agent.",error)}
  }
  if(!matches.length)matches=fallback.map(([name,url,format])=>[name,url+encodeURIComponent(query),format]);
  return matches.map(([name,url,format],index)=>({
    id:`learning-${index}-${normalizeSearchText(name)}`,
    title:`${name}: ${query}`,
    authors:"",
    abstract:state.lang==="ar"
      ?`نتيجة من وكيل المصادر التعليمية؛ افتح البحث الرسمي في ${name}. ${format==="video"?"محتوى فيديو أو شرح مرئي متاح بحسب المصدر.":"دروس أو مواد نصية متاحة بحسب المصدر."}`
      :`Learning-source agent result. Open the official ${name} search. ${format==="video"?"Video or visual lessons may be available.":"Courses or text lessons may be available."}`,
    year:"",
    url,
    provider:"LEARN FREE learning-source agent",
    type:"courses",
    open:true,
    doi:""
  }));
}
async function loadSmartLearningSuggestions(query,submit=false){
  const input=typeof query==="string"?query.trim():$("#smart-learning-query")?.value.trim()||"";
  if(input.length<2){
    $("#smart-learning-suggestions").replaceChildren();
    $("#smart-learning-status").textContent="";
    return;
  }
  $("#smart-learning-status").textContent=state.lang==="ar"?"يبحث الوكيل عن أسهل مصادر البداية…":"The learning agent is finding the easiest starting sources…";
  try{
    const endpoint=new URL("/api/learning/search",location.origin);
    endpoint.searchParams.set("q",input);
    endpoint.searchParams.set("lang",state.lang);
    const data=await getJSON(endpoint);
    const ranked=(data.matches||[]).filter(match=>match.score>0);
    const fallbackSources=[
      {name:state.lang==="ar"?"فري كود كامب":"freeCodeCamp",url:"https://www.freecodecamp.org/",format:"course",video:true,score:12},
      {name:state.lang==="ar"?"أكاديمية خان":"Khan Academy",url:"https://www.khanacademy.org/",format:"course",video:true,score:10},
      {name:state.lang==="ar"?"مقررات MIT المفتوحة":"MIT OpenCourseWare",url:"https://ocw.mit.edu/",format:"course",video:true,score:9},
      {name:state.lang==="ar"?"أوبن ستكس":"OpenStax",url:"https://openstax.org/",format:"text",video:false,score:8}
    ];
    const matches=[...(ranked.length?ranked:[]),...fallbackSources].filter((match,index,list)=>{
      const name=match.name||match.name_en||"";
      return list.findIndex(item=>(item.name||item.name_en||"")===name)===index;
    }).slice(0,4);
    $("#smart-learning-suggestions").innerHTML=matches.map(match=>`
      <a class="smart-learning-card" href="${esc(match.url)}" target="_blank" rel="noopener noreferrer">
        <b>${esc(match.name)}</b>
        <span>${esc(match.video?(state.lang==="ar"?"فيديو ودروس مرئية":"Video and visual lessons"):match.format==="text"?(state.lang==="ar"?"دروس وكتب نصية":"Text lessons"): (state.lang==="ar"?"مقرر ودروس منظمة":"Structured course"))}</span>
        <small>${esc(match.score>0?(state.lang==="ar"?"أفضل مصدر مطبق":"Top matched source"):(state.lang==="ar"?"مصدر مجاني":"Free source"))}</small>
      </a>`).join("");
    $("#smart-learning-status").textContent=matches.length
      ?(state.lang==="ar"?`بحث مجاني أولًا: ${matches.length} مصادر أصلية، مع نتائج علمية وبيانات إضافية في المحرك الموحد.`:`Free-first search: ${matches.length} original sources, plus scientific records and datasets from the unified engine.`)
      :(state.lang==="ar"?"جرّب كلمات أبسط مثل البرمجة أو الفيزياء.":"Try a simpler topic such as programming or physics.");
  }catch(error){
    const fallbackSources=[
      {name:state.lang==="ar"?"فري كود كامب":"freeCodeCamp",url:"https://www.freecodecamp.org/",format:"course",video:true},
      {name:state.lang==="ar"?"أكاديمية خان":"Khan Academy",url:"https://www.khanacademy.org/",format:"course",video:true},
      {name:state.lang==="ar"?"مقررات MIT المفتوحة":"MIT OpenCourseWare",url:"https://ocw.mit.edu/",format:"course",video:true},
      {name:state.lang==="ar"?"أوبن ستكس":"OpenStax",url:"https://openstax.org/",format:"text",video:false}
    ];
    $("#smart-learning-suggestions").innerHTML=fallbackSources.map(match=>`
      <a class="smart-learning-card" href="${esc(match.url)}" target="_blank" rel="noopener noreferrer">
        <b>${esc(match.name)}</b>
        <span>${esc(match.video?(state.lang==="ar"?"فيديو ودروس مرئية":"Video and visual lessons"):(state.lang==="ar"?"دروس وكتب نصية":"Text lessons"))}</span>
        <small>${esc(state.lang==="ar"?"مصدر مجاني موثّق":"Trusted free source")}</small>
      </a>`).join("");
    $("#smart-learning-status").textContent=state.lang==="ar"?"يتم عرض مصادر مجانية مباشرة من المنصة حتى عند تعطل الوكيل.":"Free sources are shown directly while the learning agent is unavailable.";
  }
  if(submit){
    try{
      const response=await fetch("/api/learning/plan",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({goal:input,level:"beginner"})});
      const plan=await response.json();
      if(response.ok&&Array.isArray(plan.steps)){
        const planMarkup='<article class="smart-learning-plan"><b>'+esc(plan.title)+"</b><span>"+esc(plan.note)+"</span><ol>"+plan.steps.map(step=>'<li><a href="'+esc(safeHttpUrl(step.sourceUrl)||"#")+'" target="_blank" rel="noopener noreferrer">'+esc(step.title)+" ↗</a></li>").join("")+"</ol></article>";
        $("#smart-learning-suggestions").insertAdjacentHTML("afterbegin",planMarkup);
        $("#smart-learning-status").textContent=state.lang==="ar"?"تم إعداد مسار تعلّم مجاني في نفس الخطوة.":"A free learning path is ready in this step.";
      }
    }catch(error){
      console.warn("LEARN FREE could not build the server learning plan.",error);
      const isCoding=/(برمج|code|coding|computer|python|javascript|ويب)/i.test(input);
      const isScience=/(فيزياء|physics|علوم|science|رياضيات|math|كيمياء|biology)/i.test(input);
      const fallback=isCoding
        ?{title:"مسار البرمجة للمبتدئين",steps:[["أساسيات البرمجة","https://www.freecodecamp.org/"],["تطبيقات Python وJavaScript","https://www.khanacademy.org/computing"],["مشروع عملي","https://ocw.mit.edu/"],["تحليل وتصحيح الأخطاء","https://learn.microsoft.com/"]]}
        :isScience
          ?{title:"مسار العلوم للمبتدئين",steps:[["المفاهيم الأساسية","https://openstax.org/"],["شرح ودروس مرئية","https://www.khanacademy.org/"],["دورة جامعية مجانية","https://ocw.mit.edu/"],["التحقق من المراجع","https://openalex.org/"]]}
          :{title:"مسار تعلم مجاني للهدف",steps:[["تأسيس المفاهيم","https://www.khanacademy.org/"],["مواد نصية وعروض","https://openstax.org/"],["دروس متقدمة","https://ocw.mit.edu/"],["مشروع نهائي ومراجعة","https://www.open.edu/openlearn/"]]};
      const planMarkup='<article class="smart-learning-plan"><b>'+esc(fallback.title)+"</b><ol>"+fallback.steps.map(step=>'<li><a href="'+esc(step[1])+'" target="_blank" rel="noopener noreferrer">'+esc(step[0])+" ↗</a></li>").join("")+"</ol></article>";
      $("#smart-learning-suggestions").insertAdjacentHTML("afterbegin",planMarkup);
      $("#smart-learning-status").textContent=state.lang==="ar"?"تم إعداد مسار تعلّم مجاني محلي.":"A local free learning path is ready.";
    }
    if(!$("#smart-learning-suggestions .smart-learning-plan")){
      const isCoding=/(برمج|code|coding|computer|python|javascript|ويب)/i.test(input);
      const fallback=isCoding
        ?{title:"مسار البرمجة للمبتدئين",steps:["أساسيات البرمجة","تطبيقات Python وJavaScript","مشروع عملي","تحليل وتصحيح الأخطاء"]}
        :{title:"مسار تعلّم مجاني للهدف",steps:["تأسيس المفاهيم","دروس مرئية ونصية","مشروع تطبيقي","تحقق ومراجعة"]};
      const planMarkup='<article class="smart-learning-plan"><b>'+esc(fallback.title)+"</b><ol>"+fallback.steps.map(step=>'<li>'+esc(step)+"</li>").join("")+"</ol></article>";
      $("#smart-learning-suggestions").insertAdjacentHTML("afterbegin",planMarkup);
    }
    $("#smart-learning-suggestions").scrollIntoView({behavior:"smooth",block:"nearest"});
  }
}
async function search(){
const q=$("#query").value.trim();if(!q)return;state.query=q;const searchId=++state.searchId,type=$("#type").value,year=$("#year").value,only=$("#open-only").checked;$("#status").textContent=t("loading");$("#results").innerHTML='<div class="loading">'+t("loading")+'</div>';
$("#status").dataset.freeScope="true";
const expanded=expandSearchQuery(q);
const jobs=[];if(type==="all"||type==="research")jobs.push(searchOpenAlex(expanded),searchCrossref(expanded),searchEurope(expanded),searchPubMed(expanded),searchOpenAIRE(expanded),searchHAL(expanded),searchArxiv(expanded),searchCommunity(q));if(type==="all"||type==="books")jobs.push(searchBooks(expanded),searchOpenAlexBooks(expanded));if(type==="all"||type==="courses")jobs.push(searchLearningSources(q));if(type==="all"||type==="data")jobs.push(searchDataCite(expanded),searchZenodo(expanded));if(type==="all"||type==="people")jobs.push(searchOpenAlexAuthors(expanded),searchWikidata(expanded));if(type==="all"||type==="universities")jobs.push(searchOpenAlexInstitutions(expanded));if(type==="all"||type==="heritage")jobs.push(searchWikidata(expanded));if(type==="all"||type==="books"||type==="heritage")jobs.push(searchInternetArchive(expanded));
const settled=await Promise.allSettled(jobs);if(searchId!==state.searchId)return;const failed=settled.some(item=>item.status==="rejected"),seen=new Set();
state.results=settled.filter(item=>item.status==="fulfilled").flatMap(item=>item.value).filter(item=>item.url&&item.title).filter(item=>{
const doi=normalizeSearchText(item.doi).replace(/\s+/g,"");
const title=normalizeSearchText(item.title);
const yearKey=String(item.year||"");
const key=doi?`doi:${doi}`:title?`title:${title}:${yearKey}`:"";
if(!key||seen.has(key))return false;
seen.add(key);return true;
}).filter(item=>{
const yearMatches=!year||Number(item.year)>=Number(year);
const accessTypes=new Set(["research","books","data","heritage"]);
const accessMatches=!only||!accessTypes.has(item.type)||item.open;
return yearMatches&&accessMatches;
}).slice(0,120);
$("#status").textContent=type==="courses"
?(state.lang==="ar"?`وكيل التعلم وجد ${state.results.length} مصدرًا رسميًا؛ افتح الدرس أو البحث في الفيديو والتعليم.`:`The learning agent found ${state.results.length} official sources; open courses or video learning searches.`)
:state.results.length+" "+t("count")+(failed?" · "+t("error"):"");
showResults();$("#results").innerHTML+=renderProviderLinks(q,type)
if(location.protocol!=="file:")fetch(new URL("/api/search/track",location.origin),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({term:q,lang:state.lang,useful_results:state.results.length,free_links:type==="courses"?6:0})}).catch(()=>{}).finally(()=>loadPopularSearches());
}
function showResults(){state.results.sort(compareRankedResults);if(!state.results.length){const message=t("empty");$("#results").innerHTML='<div class="empty">'+message+'</div>';return}$("#results").innerHTML=state.results.map((r,i)=>'<article class="result" dir="auto"><div class="result-head"><span class="result-provider">'+esc(r.provider)+'</span><span class="result-kind">'+esc(r.type)+(r.year?" · "+esc(r.year):"")+'</span></div><h3 dir="auto"><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+esc(r.title)+'</a></h3>'+(r.authors?'<p dir="auto">'+esc(r.authors)+'</p>':'')+(r.abstract?'<p class="result-description" dir="auto">'+esc(r.abstract)+'</p>':!r.authors?'<p>'+t("noAbstract")+'</p>':'')+'<div class="result-meta"><span class="access-status">'+(r.open?t("oa"):t("unknown"))+'</span>'+(r.doi?'<span>DOI: '+esc(r.doi)+'</span>':'')+(r.citations?'<span>'+esc(r.citations.toLocaleString(state.lang))+' '+(state.lang==="ar"?"استشهادًا":"citations")+'</span>':'')+'</div><div class="ranking-reason">'+esc(state.lang==="ar"?`رتبت وفق صلة العنوان والإتاحة وDOI وموثوقية المصدر${r.citations?" وعدد الاستشهادات":""}.`:`Ranked by title relevance, access, DOI, source index${r.citations?" and citation count":""}.`)+'</div><div class="result-actions"><a href="'+esc(r.url)+'" target="_blank" rel="noopener noreferrer">'+t("open")+' ↗</a><button type="button" data-save="'+i+'">'+(state.saved.has(r.id)?t("saved"):t("save"))+'</button></div></article>').join("")}
$("#search-form").addEventListener("submit",e=>{e.preventDefault();search()});
$("#lang").addEventListener("click",()=>{const index=supportedLanguages.indexOf(state.lang);state.lang=supportedLanguages[(index+1)%supportedLanguages.length];writeStored("lf-lang",state.lang);render();loadPopularSearches();if(state.query){showResults();$("#results").innerHTML+=renderProviderLinks(state.query)}});
const popularSearches=$("#popular-searches");
if(popularSearches)popularSearches.addEventListener("click",event=>{
const button=event.target.closest("[data-popular-query]");
if(!button)return;
$("#query").value=button.dataset.popularQuery;
search();
});
["type","year","open-only"].forEach(id=>$("#"+id).addEventListener("change",()=>{if(state.query)search()}));
$("#results").addEventListener("click",e=>{const b=e.target.closest("[data-save]");if(!b)return;const r=state.results[Number(b.dataset.save)];state.saved.has(r.id)?state.saved.delete(r.id):state.saved.add(r.id);writeStored("lf-saved",[...state.saved]);showResults()});
$("#field-grid").addEventListener("click",e=>{const b=e.target.closest("[data-query]");if(b){$("#query").value=b.dataset.query;search();$("#discover").scrollIntoView({behavior:"smooth"})}});
$("#export-saved").addEventListener("click",()=>{const blob=new Blob([JSON.stringify([...state.saved],null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="learn-free-saved-ids.json";a.click();URL.revokeObjectURL(a.href)});
const learningPlanForm=$("#learning-plan-form");
if(learningPlanForm)learningPlanForm.addEventListener("submit",async e=>{
e.preventDefault();
const data=new FormData(e.currentTarget),status=$("#learning-plan-status"),result=$("#learning-plan-result");
status.textContent=state.lang==="ar"?"جارٍ بناء مسار التعلم…":"Building your learning path…";
result.hidden=true;
try{
const response=await fetch("/api/learning/plan",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({goal:String(data.get("goal")||""),level:String(data.get("level")||"beginner")})});
const payload=await response.json();
if(!response.ok)throw new Error(payload.error||"Could not create a learning plan.");
result.innerHTML='<h3>'+esc(payload.title)+"</h3>"+'<p>'+esc(payload.note)+"</p>"+'<div class="coach-steps">'+payload.steps.map(step=>'<article class="coach-step"><small>'+esc(String(step.order).padStart(2,"0"))+"</small><b>"+esc(step.title)+"</b><a href='"+esc(safeHttpUrl(step.sourceUrl)||"#")+"' target='_blank' rel='noopener noreferrer'>"+(state.lang==="ar"?"افتح المصدر":"Open source")+" ↗</a></article>").join("")+"</div>";
result.hidden=false;status.textContent=state.lang==="ar"?"تم إنشاء مسار أولي؛ اختر خطوة وابدأ.":"A starter path is ready; choose a step and begin.";
const memberToken=sessionStorage.getItem("lf-member-token");
if(memberToken){
const saved=await fetch("/api/members/progress",{method:"POST",headers:{Authorization:"Bearer "+memberToken,"content-type":"application/json"},body:JSON.stringify({goal:String(data.get("goal")||""),level:String(data.get("level")||"beginner"),completed_steps:[]})});
if(saved.ok)status.textContent=state.lang==="ar"?"تم إنشاء المسار وحفظ تقدّمك داخل حسابك.":"Your starter path and progress are saved.";
}
}catch(error){status.textContent=state.lang==="ar"?`تعذر إنشاء المسار: ${error.message}`:`Could not create the plan: ${error.message}`}
});
async function handleMemberForm(form,endpoint){
form.addEventListener("submit",async event=>{
event.preventDefault();
const data=new FormData(event.currentTarget),statusNode=$("#member-status");
statusNode.textContent=state.lang==="ar"?"جارٍ تجهيز الحساب…":"Preparing account…";
try{
const response=await fetch(endpoint,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({display_name:String(data.get("display_name")||""),secret:String(data.get("secret")||""),language:state.lang})});
const payload=await response.json();
if(!response.ok)throw new Error(payload.error||"Sign-in failed.");
sessionStorage.setItem("lf-member-token",payload.token);
const author=$("#message-form [name=author]");
if(author&&!author.value)author.value=payload.member.display_name;
statusNode.textContent=state.lang==="ar"?`تم الدخول كـ ${payload.member.display_name}. يمكن حفظ التقدم ودخول غرف النقاش.`:`Signed in as ${payload.member.display_name}. You can save progress and join discussions.`;
event.currentTarget.reset();
}catch(error){statusNode.textContent=state.lang==="ar"?`تعذر الدخول: ${error.message}`:`Sign-in failed: ${error.message}`}
});
}
const memberRegister=$("#member-register-form"),memberLogin=$("#member-login-form");
if(memberRegister)handleMemberForm(memberRegister,"/api/members/register");
if(memberLogin)handleMemberForm(memberLogin,"/api/members/login");
const smartLearningForm=$("#smart-learning-form");
const smartLearningQuery=$("#smart-learning-query");
let smartLearningTimer=0;
if(smartLearningQuery){
smartLearningQuery.addEventListener("input",()=>{
clearTimeout(smartLearningTimer);
smartLearningTimer=setTimeout(()=>loadSmartLearningSuggestions(smartLearningQuery.value,false),350);
});
}
if(smartLearningForm)smartLearningForm.addEventListener("submit",event=>{
event.preventDefault();
const input=smartLearningQuery?.value.trim()||"";
if(input.length>=2){
const hiddenQuery=$("#query");if(hiddenQuery)hiddenQuery.value=input;
const hiddenType=$("#type");if(hiddenType)hiddenType.value="all";
const hiddenYear=$("#year");if(hiddenYear)hiddenYear.value="";
const hiddenOpen=$("#open-only");if(hiddenOpen)hiddenOpen.checked=true;
search();
}
const isCoding=/(برمج|code|coding|computer|python|javascript|ويب)/i.test(input);
const plan=isCoding
?{title:"مسار البرمجة للمبتدئين",steps:["أساسيات البرمجة","تطبيقات Python وJavaScript","مشروع عملي","تحليل وتصحيح الأخطاء"]}
:{title:"مسار تعلّم مجاني للهدف",steps:["تأسيس المفاهيم","دروس مرئية ونصية","مشروع تطبيقي","تحقق ومراجعة"]};
const suggestions=$("#smart-learning-suggestions");
if(suggestions)suggestions.innerHTML='<article class="smart-learning-plan"><b>'+esc(plan.title)+"</b><ol>"+plan.steps.map(step=>'<li>'+esc(step)+"</li>").join("")+"</ol></article>";
loadSmartLearningSuggestions(input,false);
window.setTimeout(()=>{
if(suggestions&&!suggestions.querySelector(".smart-learning-plan")){
suggestions.insertAdjacentHTML("afterbegin",' <article class="smart-learning-plan"><b>'+esc(plan.title)+"</b><ol>"+plan.steps.map(step=>'<li>'+esc(step)+"</li>").join("")+"</ol></article>");
}
suggestions?.scrollIntoView({behavior:"smooth",block:"nearest"});
},900);
});
document.querySelectorAll("[data-learning-query]").forEach(button=>{
button.addEventListener("click",()=>{
const input=button.dataset.learningQuery||"";if(smartLearningQuery)smartLearningQuery.value=input;
const hiddenQuery=$("#query");if(hiddenQuery)hiddenQuery.value=input;
const hiddenType=$("#type");if(hiddenType)hiddenType.value="all";
const hiddenYear=$("#year");if(hiddenYear)hiddenYear.value="";
const hiddenOpen=$("#open-only");if(hiddenOpen)hiddenOpen.checked=true;
loadSmartLearningSuggestions(input,true);
search();
});
});
const directoryForm=$("#directory-form");if(directoryForm)directoryForm.addEventListener("submit",searchDirectory);const directoryLoadMore=$("#directory-load-more");if(directoryLoadMore)directoryLoadMore.addEventListener("click",loadMoreDirectoryRecords);const directoryKind=$("#directory-kind"),directoryAffiliationWrap=$("#directory-affiliation-wrap");if(directoryKind&&directoryAffiliationWrap){const updateAffiliationVisibility=()=>{directoryAffiliationWrap.hidden=directoryKind.value!=="scientists"};directoryKind.addEventListener("change",updateAffiliationVisibility);updateAffiliationVisibility()}
const siteMenu=$("#site-menu");
if(siteMenu){
  siteMenu.querySelectorAll("[data-menu-section]").forEach(link=>{
    link.addEventListener("click",()=>{
      const section=$("#"+link.dataset.menuSection);
      if(section){
        document.querySelectorAll(".menu-section.is-open").forEach(openSection=>{
          if(openSection!==section)openSection.classList.remove("is-open");
        });
        section.classList.add("is-open");
        window.setTimeout(()=>section.scrollIntoView({behavior:"smooth",block:"start"}),0);
      }
      siteMenu.open=false;
    });
  });
}
document.querySelectorAll("[data-open-section]").forEach(link=>{
  link.addEventListener("click",()=>{
    const section=$("#"+link.dataset.openSection);
    if(section){
      document.querySelectorAll(".menu-section.is-open").forEach(openSection=>{
        if(openSection!==section)openSection.classList.remove("is-open");
      });
      section.classList.add("is-open");
      window.setTimeout(()=>section.scrollIntoView({behavior:"smooth",block:"start"}),0);
    }
  });
});
render();
loadCommunityResources();
loadAgentHighlights();
loadCatalogCoverage();
loadGlobalSearchCoverage();
loadPopularSearches();
if(typeof globalThis.setInterval==="function"&&!globalThis.__learnfreeHighlightsTimer){
globalThis.__learnfreeHighlightsTimer=globalThis.setInterval(()=>loadAgentHighlights(),30*60*1000);
}
if(storageUnavailable)$("#status").textContent=state.lang==="ar"?"تعذر الوصول إلى التخزين المحلي في هذا المتصفح.":"Browser storage is unavailable; saved data may not persist.";
if("serviceWorker"in navigator&&location.protocol!=="file:")window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(error=>console.error("LEARN FREE offline support could not be enabled.",error)));
})();