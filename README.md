# LEARN FREE — Open Knowledge for Everyone

LEARN FREE is an Arabic-first, free discovery portal connecting learners to original research, books, courses, data, scholars, historians, and cultural collections. The interface includes Arabic and English; other languages can use the browser's built-in page translation. Provider metadata stays in the source language. The portal links to original records and does not copy or redistribute protected full text.

See the [Arabic product roadmap](./ROADMAP_AR.md) for prioritized milestones and the [24-role agent design](./AGENTS_AR.md) for the proposed human-reviewed workflow. These agent roles are a design, not 24 currently running bots.

## Run and test the app

Requires Node.js 20.19+ (or 22.12+) and npm.

```bash
npm install
npm run check
npm test
npm run build:assistant
python3 -m http.server 8000
```

Open `http://localhost:8000/`. Direct API searches need an internet connection. The on-device assistant is at `http://localhost:8000/dist/assistant.html`; WebGPU generally requires HTTPS or localhost. Saved items stay in the current browser. Shared rooms and resource/research submissions require the Cloudflare deployment below; a static-only preview cannot receive submissions.

## Optional on-device AI assistant

The separate assistant page uses WebLLM and the `Qwen3.5-0.8B-q4f16_1-MLC` model. It only initializes after the visitor explicitly selects **Load model**. The first run downloads model files and WebGPU runtime assets from their public hosts; the model needs about 1.6 GB of GPU memory, and actual storage/download size and performance vary by browser and device. Prompts are processed in the browser and are not sent to LEARN FREE or an AI service. After a successful first download, the browser-managed cache may allow later offline use, but browsers can clear or evict cached data; no offline availability is guaranteed.

The assistant has no access to live search, private user data, or the portal's catalogs. It answers only from its model and the prompt the visitor enters, so verify important claims against the linked sources. For health questions it is limited to general education and must not diagnose or prescribe; it is not a substitute for a clinician or emergency services. The model's source family is published under Apache-2.0; see the [Qwen3.5 model card](https://huggingface.co/Qwen/Qwen3.5-0.8B). Model weights are downloaded and cached by the browser rather than stored in this Git repository.

## Deploy shared rooms and the review service on Cloudflare

The Worker serves the site and same-origin API. D1 stores public discussion messages, research proposals, and resource-source proposals. A moderator token is stored as a Worker secret, never in the browser bundle.

1. Install/use a recent Wrangler CLI and authenticate: `npx wrangler login`.
2. The existing D1 database is configured as `learnfree` in `wrangler.toml`. If setting up a separate database, create it with `npx wrangler d1 create learnfree` and update its ID in the config.
3. Apply the schema and starter rooms: `npx wrangler d1 migrations apply learnfree --remote`.
4. Add a private moderator credential: `openssl rand -hex 32 | npx wrangler secret put ADMIN_TOKEN`.
5. Publish the site and API: `npm run deploy`.

For local Worker development, apply migrations with `npx wrangler d1 migrations apply learnfree --local`, then run `npm run dev:edge`. A static-only server is still useful for UI work but cannot persist data across users.

Rooms are public and use anonymous display names; do not post private or sensitive information. The moderator can create rooms, remove inappropriate messages, and review research and resource proposals. Source suggestions receive basic metadata checks only; automation does not verify provider identity, licensing, or educational quality. A human must review those points and approve a source before it appears in the public resource catalog. Research proposals also require human approval; metadata checks do not evaluate methods, detect fabricated science, or replace peer review.

## Connected discovery sources

Federated search runs independent public APIs in parallel and shows partial results if a provider is unavailable:

- Research metadata and preprints: OpenAlex, Crossref, Europe PMC, PubMed, OpenAIRE, HAL, arXiv, and community records approved by a moderator.
- Academic books and digital collections: OpenAlex book records, Open Library, and Internet Archive.
- Additional library collections: UNESCO UNESDOC, Project Gutenberg, Gallica, NYPL Digital Collections, NCBI Bookshelf, and the Biodiversity Heritage Library. Public-domain and item reuse status varies by country and record; verify the rights at the source.
- Data and research outputs: DataCite and Zenodo.
- Researcher profiles: OpenAlex author records and Wikidata, with source-reported topics, affiliations, work counts, and citation counts when available.
- Universities and research organizations: OpenAlex institution records, with country, institution type, homepage, and linked work counts when available.

Course discovery links include MIT OpenCourseWare, Harvard Online, Open Yale Courses, Stanford Online, Oxford Podcasts, Coursera, edX, Class Central, OpenStax, OER Commons, Khan Academy, UNESCO Open Learning, UN CC:e-Learn, GCFGlobal Excel tutorials, Excel Easy, OpenLearn, freeCodeCamp, Microsoft Learn, IBM SkillsBuild, Cisco Skills for All, Kaggle Learn, CK-12, TED-Ed, Crash Course, BBC Learning English, and AWS Skill Builder. Business-learning links include [Saylor Business Academy](https://www.saylor.org/academies/business/), [MIT OpenCourseWare management materials](https://ocw.mit.edu/search/?q=management), and [OpenLearn business and management courses](https://www.open.edu/openlearn/money-business). Gies Online's [official program catalog](https://giesonline.illinois.edu/explore-programs/explore-online-programs) lists online business courses, certificates, and degrees; costs and admission requirements belong to Gies, and LEARN FREE links to the catalog without copying course materials. The free links are subject-related learning resources, not an accredited MBA or a replacement for a paid program's content or credential. Some providers offer optional paid certificates or have course-specific terms; check the provider before enrolling. The curated directory also links to UNESCO's UNESDOC library, the Bibliotheca Alexandrina, WorldCat, the Digital Public Library of America, the US National Archives Catalog, and other university, library, and heritage collections. These are links to each provider's own catalog, not copied or merged course content; coverage and access vary by institution.

### Free alternatives to paid learning platforms

These are ten well-known subscription or paid-course platforms, not an objective ranking. The alternatives teach overlapping subjects but are not unauthorized copies of the paid course, instructor, certificate, or platform content. Free audits, course access, and certificates vary by course and region.

| Paid platform | Legal free/open alternatives by subject |
| --- | --- |
| [Coursera](https://www.coursera.org/) | [OpenLearn](https://www.open.edu/openlearn/), [MIT OpenCourseWare](https://ocw.mit.edu/), [OpenStax](https://openstax.org/); audit access may be offered on some courses |
| [edX](https://www.edx.org/) | [MIT OpenCourseWare](https://ocw.mit.edu/), [OpenLearn](https://www.open.edu/openlearn/), [OpenStax](https://openstax.org/); audit access and duration vary |
| [Udemy](https://www.udemy.com/) | [freeCodeCamp](https://www.freecodecamp.org/learn/), [Khan Academy](https://www.khanacademy.org/), [GCFGlobal](https://edu.gcfglobal.org/) |
| [LinkedIn Learning](https://www.linkedin.com/learning/) | [Microsoft Learn](https://learn.microsoft.com/training/), [IBM SkillsBuild](https://skillsbuild.org/), [Cisco Skills for All](https://skillsforall.com/) |
| [Pluralsight](https://www.pluralsight.com/) | [Microsoft Learn](https://learn.microsoft.com/training/), selected free [AWS Skill Builder](https://skillbuilder.aws/) material, [freeCodeCamp](https://www.freecodecamp.org/learn/) |
| [Skillshare](https://www.skillshare.com/) | [MIT OpenCourseWare](https://ocw.mit.edu/), [OpenLearn](https://www.open.edu/openlearn/), [TED-Ed](https://ed.ted.com/) |
| [MasterClass](https://www.masterclass.com/) | [TED-Ed](https://ed.ted.com/), [Crash Course](https://thecrashcourse.com/), and open university lectures such as [Open Yale Courses](https://oyc.yale.edu/) |
| [Brilliant](https://brilliant.org/) | [Khan Academy](https://www.khanacademy.org/), [OpenStax](https://openstax.org/), [CK-12](https://www.ck12.org/) |
| [DataCamp](https://www.datacamp.com/) | [Kaggle Learn](https://www.kaggle.com/learn), [freeCodeCamp](https://www.freecodecamp.org/learn/), [Microsoft Learn](https://learn.microsoft.com/training/) |
| [Babbel](https://www.babbel.com/) | [BBC Learning English](https://www.bbc.co.uk/learningenglish) and [Duolingo's free learning tier](https://www.duolingo.com/) |

### Research at scale

The [OpenAlex public works API](https://api.openalex.org/works?per-page=1&select=id) reported **301,641,595 scholarly-work records** when checked on 2026-12-29. This is metadata coverage—not 301 million freely downloadable papers, not a quality ranking, and not a promise that every record is a peer-reviewed article. LEARN FREE searches the index on demand and prefers the repository landing page or PDF identified in OpenAlex's best-open-access location. We should not copy a million papers or their full text into GitHub or Cloudflare. A responsible next step is subject-based, paginated discovery with a transparent selection rule (for example, open-access location, publication type, date, and topic); citations can aid discovery but do not establish quality. Users should verify the paper, its license, and any corrections or retractions at the original source.

The on-demand knowledge directory lets visitors search OpenAlex researcher profiles and institutions by name or scientific field, optionally filter researcher profiles by a university or institute's reported OpenAlex affiliation, and browse/query library catalogs directly. Field shortcuts cover all sciences and include medicine, surgery, physics, atomic and nuclear science, astronomy, computing, and other disciplines; selecting one starts a topic search across connected sources rather than claiming a complete subject database. The university directory pages through OpenAlex's education-institution records, including a broad browse mode; it is limited to that index's coverage and API availability, not a locally maintained or guaranteed-complete list of every university. Profiles show only source-provided topics, affiliations, identifiers, and bibliometric counts; affiliation matches are based on the closest institution record returned by OpenAlex and should be verified at the source. Institution APIs do not expose a consistent worldwide faculty/department hierarchy, so department listings link to institutional catalogs when available rather than implying global completeness.

Institution-filtered researcher results can be paged through OpenAlex's available author profiles. This is not an official or complete faculty roster: missing profiles, affiliations, and works should be checked with the university and the original source.

When OpenAlex reports a best open-access location for a work, the result links to that repository landing page (or its PDF when no landing page is supplied) instead of sending the visitor straight to the DOI. This only uses locations identified by the metadata provider; it does not bypass a paywall.

Merged results are ordered by query-text relevance, then DOI presence, stated open-access availability, and publication date. These signals improve discovery but are not a source-trust or research-quality score. Google Scholar, Semantic Scholar, CORE, and BASE are available as query-specific direct-search links; their result sets are not merged because they do not all provide an appropriate unrestricted API for this client. Course catalogs and other providers also open at their own search pages; these results are not presented as merged unless a supported API supplies records. Author work and citation counts are descriptive bibliometric signals, not measures of merit or scientific quality. University department structures are not consistently described in global metadata, so records are limited to what each index provides. API access, terms, rate limits, and uptime vary. There is no single complete index of all human knowledge, and some platforms prohibit or restrict automated federated search. Search results are metadata, not proof of quality, peer review, open licensing, or free full text. Verify the record and rights at the original source.

## Privacy, safety, and limits

- There are no accounts, advertising trackers, or paid AI/model calls.
- Room messages are public; moderator actions require the server-side `ADMIN_TOKEN`.
- Suggestions are stored as pending metadata in D1 until an editor decides to approve or reject them; only approved sources appear in the public resource catalog.
- This initial deployment has no identity verification, end-to-end private rooms, or guaranteed abuse prevention. Keep moderator access limited and review public content.
- Third-party search services may be unavailable, change their APIs, or enforce usage policies. LEARN FREE does not proxy or scrape protected full text.
- No certificate, accreditation, or guarantee of scholarly validity is implied.

## Independence

LEARN FREE is an independent initiative, not affiliated with or endorsed by the United Nations, any government, university, or publisher.
