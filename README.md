# LEARN FREE — Open Knowledge for Everyone

LEARN FREE is an Arabic-first, free discovery portal connecting learners to original research, books, courses, data, scholars, historians, and cultural collections. The interface includes Arabic and English; other languages can use the browser's built-in page translation. Provider metadata stays in the source language. The portal links to original records and does not copy or redistribute protected full text.

## Run and test the static app

Requires Node.js 20+ for checks. No application package dependencies are required.

```bash
npm run check
npm test
python3 -m http.server 8000
```

Open `http://localhost:8000/`. Direct API searches need an internet connection. In this static preview, saved items and suggestions stay in the current browser; shared rooms and the review service need the Cloudflare deployment below.

## Deploy shared rooms and the review service on Cloudflare

The Worker serves the site and same-origin API. D1 stores public discussion messages and research proposals. A moderator token is stored as a Worker secret, never in the browser bundle.

1. Install/use a recent Wrangler CLI and authenticate: `npx wrangler login`.
2. The existing D1 database is configured as `learnfree` in `wrangler.toml`. If setting up a separate database, create it with `npx wrangler d1 create learnfree` and update its ID in the config.
3. Apply the schema and starter rooms: `npx wrangler d1 migrations apply learnfree --remote`.
5. Add a private moderator credential: `openssl rand -hex 32 | npx wrangler secret put ADMIN_TOKEN`.
6. Publish the site and API: `npm run deploy`.

For local Worker development, apply the migration with `npx wrangler d1 migrations apply learnfree-db --local`, then run `npm run dev:edge`. A static-only server is still useful for UI work but cannot persist data across users.

Rooms are public and use anonymous display names; do not post private or sensitive information. The moderator can create rooms, remove inappropriate messages, and review research proposals. The metadata assistant checks field completeness and duplicate DOI submissions only. It does not evaluate methods, detect fabricated science, or replace peer review. A human must approve a proposal before it appears in the community search index.

## Connected discovery sources

Federated search runs independent public APIs in parallel and shows partial results if a provider is unavailable:

- Research metadata and preprints: OpenAlex, Crossref, Europe PMC, PubMed, OpenAIRE, HAL, arXiv, and community records approved by a moderator.
- Academic books and digital collections: OpenAlex book records, Open Library, and Internet Archive.
- Data and research outputs: DataCite and Zenodo.
- Researcher profiles: OpenAlex author records and Wikidata, with source-reported topics, affiliations, work counts, and citation counts when available.
- Universities and research organizations: OpenAlex institution records, with country, institution type, homepage, and linked work counts when available.

Course discovery links include MIT OpenCourseWare, Harvard Online, Open Yale Courses, Stanford Online, Oxford Podcasts, Coursera, edX, Class Central, OpenStax, OER Commons, and Khan Academy. The curated directory also links to the Bibliotheca Alexandrina, WorldCat, the Digital Public Library of America, the US National Archives Catalog, and other university, library, and heritage collections. These are links to each provider's own search, not merged results; coverage and access vary by institution.

The on-demand knowledge directory lets visitors search OpenAlex researcher profiles and institutions by name or scientific field, optionally filter researcher profiles by a university or institute's reported OpenAlex affiliation, and browse/query library catalogs directly. The university directory pages through OpenAlex's education-institution records, including a broad browse mode; it is limited to that index's coverage and API availability, not a locally maintained or guaranteed-complete list of every university. Profiles show only source-provided topics, affiliations, identifiers, and bibliometric counts; affiliation matches are based on the closest institution record returned by OpenAlex and should be verified at the source. Institution APIs do not expose a consistent worldwide faculty/department hierarchy, so department listings link to institutional catalogs when available rather than implying global completeness.

Merged results are ordered by query-text relevance, then DOI presence, stated open-access availability, and publication date. These signals improve discovery but are not a source-trust or research-quality score. Google Scholar, Semantic Scholar, CORE, and BASE are available as query-specific direct-search links; their result sets are not merged because they do not all provide an appropriate unrestricted API for this client. Course catalogs and other providers also open at their own search pages; these results are not presented as merged unless a supported API supplies records. Author work and citation counts are descriptive bibliometric signals, not measures of merit or scientific quality. University department structures are not consistently described in global metadata, so records are limited to what each index provides. API access, terms, rate limits, and uptime vary. There is no single complete index of all human knowledge, and some platforms prohibit or restrict automated federated search. Search results are metadata, not proof of quality, peer review, open licensing, or free full text. Verify the record and rights at the original source.

## Privacy, safety, and limits

- There are no accounts, advertising trackers, or paid AI/model calls.
- Room messages are public; moderator actions require the server-side `ADMIN_TOKEN`.
- Suggestions are stored as pending metadata until an editor decides to approve or reject them.
- This initial deployment has no identity verification, end-to-end private rooms, or guaranteed abuse prevention. Keep moderator access limited and review public content.
- Third-party search services may be unavailable, change their APIs, or enforce usage policies. LEARN FREE does not proxy or scrape protected full text.
- No certificate, accreditation, or guarantee of scholarly validity is implied.

## Independence

LEARN FREE is an independent initiative, not affiliated with or endorsed by the United Nations, any government, university, or publisher.
