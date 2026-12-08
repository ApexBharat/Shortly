# Shortly

A news PWA, like InShorts, that shows only the news worth knowing from the last 24 hours: what's happening across India plus key world news, without crime, accidents, tragedy and gossip. Built because InShorts shows mostly irrelevant or political news even with filters.

## Hard rules

These apply to Shortly (`fetcher/`, `app/`). `daily-brief/` is a separate app with its own rules; see below.

- Shortly must find and rank news by itself. No AI/LLM calls and no paid news APIs, at build time or runtime.
- Free hosting only: GitHub Actions for the fetch job, GitHub Pages for the app.
- Never show crime, accidents, tragedy or celebrity gossip, unless a story is covered so widely it is national news.
- Keep a balanced mix: politics must not dominate.

## Layout

- `fetcher/` Node 22 (ESM). Fetches RSS, filters, ranks, writes `news.json`.
  - `sources.json` outlets, trust `weight`, `foreign` flag, category hint
  - `src/rules.js` noise words, noise URL parts, category keywords (words with capitals match case-sensitively)
  - `src/pipeline.js` 24h window, dedupe, noise flag, classify, TF-IDF clustering, scoring, balanced selection (`DEFAULTS` holds all tuning knobs)
  - `src/feeds.js` RSS 2.0 / Atom / RDF parsing
  - `test/` node:test unit tests: `npm test`
- `.github/workflows/deploy-app.yml` tests, builds `app/` (base path from Pages) and deploys to GitHub Pages on app changes to `main`.
- `.github/workflows/fetch-news.yml` is scheduled hourly at :07 (GitHub runs it only every few hours; see Known issues) and on manual dispatch; a manual run with `dry_run: true` ranks and prints the full list in the log without publishing (use it to trial tuning on a branch). Force-pushes `data/news.json` and `data/report.json` to the single-commit `data` branch.
- `app/` React + Vite PWA (plain JSX). `npm run dev`, `npm run build`, `npm test`.
  - Immersive by design: the screen shows only the card stack plus Like and Share. No top bar, tabs, filters or banners; status goes in a transient snackbar.
  - `src/news.js` feed URL, fetch, normalize, saved copy in localStorage, likes (device-only, newest 300), formatting (unit tested)
  - `src/App.jsx` loads/refreshes the feed, like/share actions, end card ("all caught up", start again, check for new stories)
  - `src/CardStack.jsx` swipeable stack: swipe left = next, right = back; arrows/j/k and wheel on desktop; tap opens the article. Geometry in `src/stack.js` (unit tested)
  - `src/Card.jsx` one story, full-bleed photo with category, age, headline and summary on a dark fade; category-coloured fallback if the image fails
  - `src/share.js` Web Share sheet, falls back to copying the link
  - `src/pwa.js` service worker registration (updates apply when the app is in the background), image warming
  - `vite.config.js` manifest and Workbox caching: news.json network-first (cache answers tagged `X-Shortly-From-Cache`), images cache-first. `BASE_PATH` env sets the Pages base (e.g. `/shortly/`).

## Ranking in one paragraph

Stories reported by many independent trusted outlets rank highest (one vote per outlet, log-scaled), weighted by freshness (12h half-life). Stories only foreign outlets covered get x0.6. Informative stories (science-tech, environment, health, education) are usually single-outlet and can't win on coverage, so ~34% of the list is reserved for them and the final order puts at least one in every 3 cards. Selection caps each category (politics 15%, world 30%, sports 10%, others 25%) and allows at most 2 stories per topic (topic = similar text or a shared trending headline word). Politics and governance mean India's; a foreign story that matches them is filed as world.

## news.json shape

```json
{
  "generatedAt": "ISO date",
  "windowHours": 24,
  "categories": { "economy": "Economy & Business", "...": "..." },
  "stories": [{
    "id": "string", "title": "string", "summary": "<= 60 words",
    "category": "politics|governance|economy|science-tech|environment|health|education|sports|world|india",
    "region": "india|world", "link": "url", "image": "url|null",
    "publishedAt": "ISO date", "sources": [{ "name": "string", "url": "url" }],
    "sourceCount": 3, "score": 1.23
  }]
}
```

Read it from `https://raw.githubusercontent.com/ApexBharat/shortly/data/data/news.json`.

## Next steps

1. ~~App~~ done: swipeable card stack with like and share, offline, installable.
2. ~~Deploy~~ `.github/workflows/deploy-app.yml` builds `app/` and publishes to Pages on app changes to `main` (Pages source: GitHub Actions). Site: https://apexbharat.github.io/Shortly/
3. **Tune (next):** review a few days of `report.json` and results; adjust rules and weights.

## Known issues

- Indian Express returns HTTP 403 to all four feeds from GitHub's runners (since 2026-12-04). Not worked around; drop or replace those feeds if it persists.
- GitHub's hourly schedule fires irregularly: none for the first ~21h, then every 5–13h instead of hourly (seen 2026-12-04..08). For true hourly updates use an outside timer (e.g. cron-job.org calling the workflow_dispatch API with a fine-grained token, Actions: write).
- Some single-source picks are state-level news (e.g. a district hospital unit). A location filter would need a list of place names; not done.
- Tail of the list can include weak 1–2 source stories; tune via rules.

## Daily Brief (`daily-brief/`)

A separate PWA, added by the owner's decision: it uses an LLM and Cloudflare, so Shortly's no-AI and GitHub-only hosting rules don't apply to it. Setup and details: `daily-brief/README.md`.

- `worker/` Cloudflare Worker (plain JS, `@anthropic-ai/sdk`). Cron `30 18,2,10 * * *` starts an edition (The Hindu RSS, dedupe, top 30 by section quota); cron `*/5 * * * *` writes `STORIES_PER_RUN` stories per run (free plan: 50 subrequests per run); publishes to KV `edition:latest` only when complete, else keeps the previous one. `GET /api/latest`, `GET /api/status`, `POST /api/run` (RUN_TOKEN). LLM provider via `LLM_PROVIDER`/`LLM_MODEL` (anthropic default `claude-opus-5-5`, effort `low`, structured output, refusal fallback; openai; gemini). Config in `src/config.js`, prompt and validation in `src/llm.js`. Tests: `npm test` (fake fetch and KV).
- `app/` Vite + vanilla JS PWA: home list with section chips, Medium-style reader. `npm run dev` serves `dev/sample-edition.json` (labelled sample, dev only) at `/api/latest`. `VITE_API_URL` points builds at the Worker. Tests: `npm test`.
- Rules: never store or show full article text (in memory only); 8-word copy check with one retry; premium (`isAccessibleForFree:false`) and robots-blocked pages use the RSS description only; link every story to The Hindu; no Hindu images or logo (Unsplash with credit, gradient + emoji fallback); label summaries as AI-written.

## Conventions

- Run `npm test` in `fetcher/` before committing pipeline changes.
- Keep tuning values in config (`sources.json`, `rules.js`, `DEFAULTS`), not scattered in code.
