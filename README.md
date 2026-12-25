# LEARN FREE

LEARN FREE is an independent, multilingual starting point for finding free learning materials, open research and cultural knowledge. It links learners to original publishers instead of copying third-party content.

## Run locally

No package installation or build step is required. With Node.js installed, run the checks:

```sh
npm test
node --check service-worker.js
```

To try the installable/offline app, serve this directory over HTTP (service workers do not run from `file://`):

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000/LEARN_FREE_Global.html`.

## Included in this MVP

- English and Arabic interfaces, learning paths, and a curated catalog of 14 linked resources.
- Scholarly metadata search across OpenAlex, Crossref and Europe PMC, with subject, publication-year and verified-open-access filters.
- A structured contribution draft for research, books, datasets, learning resources, and scholar or historian records. Drafts remain in the submitting browser and can be exported as JSON; the MVP does not send, review, or publish them.
- Local catalog search and filters for subject, level, language, and saved items.
- Favorites stored only in the current browser using `localStorage`.
- A web app manifest and service worker that cache the app shell for offline access. External search APIs and provider sites still require an internet connection.
- Automated checks using Node's built-in test runner; no third-party packages are needed.

## Scope and trust

This repository currently contains a static, client-side MVP. It does not provide accounts, hosted course content, certificates, accreditation, a learning management system, or a backend contribution review workflow. Contribution drafts and saved favorites are private to one browser and are not synced. The contribution form stores metadata and links only, not uploaded full text; verify rights and licenses at the source. Providers control their own content, access, licenses, and availability; check those terms before reusing materials. External scholarly search results are metadata, not a guarantee of free full text.

To expand the catalog, update `learningCatalog` in `LEARN_FREE_Global.html` with a stable resource ID, bilingual title and description, subject, level, language, resource type, and the original provider URL. Verify the provider's access and license terms before listing an item as open or free.