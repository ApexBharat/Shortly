# Shortly

A news PWA, like InShorts, that shows only the news worth knowing from the last 24 hours: what's happening across India plus key world news, without crime, accidents, tragedy and gossip. Built because InShorts shows mostly irrelevant or political news even with filters.

## Hard rules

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
- `.github/workflows/fetch-news.yml` runs hourly at :17 and on manual dispatch; force-pushes `data/news.json` and `data/report.json` to the single-commit `data` branch.
- `app/` React + Vite PWA (plain JSX). `npm run dev`, `npm run build`, `npm test`.
  - `src/news.js` feed URL, fetch, normalize, saved copy in localStorage, formatting (unit tested)
  - `src/App.jsx` scroll-snap feed (one card per screen), category filter, offline/stale bar, refresh on return
  - `src/Card.jsx` one story; image flexes so text never clips; category-coloured fallback if the image fails
  - `src/pwa.js` service worker registration (updates apply when the app is in the background), image warming
  - `vite.config.js` manifest and Workbox caching: news.json network-first (cache answers tagged `X-Shortly-From-Cache`), images cache-first. `BASE_PATH` env sets the Pages base (e.g. `/shortly/`).

## Ranking in one paragraph

Stories reported by many independent trusted outlets rank highest (one vote per outlet, log-scaled), weighted by freshness (12h half-life). Stories only foreign outlets covered get x0.6. Selection caps each category (politics 20%, world 30%, sports 10%, others 25%) and allows at most 2 stories per topic (topic = similar text or a shared trending headline word).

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

1. ~~App~~ done: swipe cards, category filter, offline, install.
2. ~~Deploy~~ `.github/workflows/deploy-app.yml` builds `app/` and publishes to Pages on app changes to `main` (Pages source: GitHub Actions). Site: https://apexbharat.github.io/Shortly/
3. **Tune (next):** review a few days of `report.json` and results; adjust rules and weights.

## Known issues

- Indian Express returns HTTP 403 when hit several times in a few minutes; fine at hourly cadence, watch `report.json`.
- Tail of the list can include weak 1–2 source stories; tune via rules.
- A cluster's summary can come from a different article than its headline (seen: Lalu Prasad headline with a Prashant Kishor summary). Take title and summary from the same item.

## Conventions

- Run `npm test` in `fetcher/` before committing pipeline changes.
- Keep tuning values in config (`sources.json`, `rules.js`, `DEFAULTS`), not scattered in code.
