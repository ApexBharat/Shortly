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
- `.github/workflows/fetch-news.yml` runs hourly at :17 and on manual dispatch; force-pushes `data/news.json` and `data/report.json` to the single-commit `data` branch.
- `app/` (to build next) React + Vite PWA.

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

1. **App (next):** React + Vite PWA in `app/`. InShorts-style full-screen cards, swipe up/down to move between stories. Each card: image, headline, summary, category chip, "Covered by N outlets" with source names, "Read full story" link. Category filter. Works offline (service worker caches the last news.json and images). Installable (manifest, icons). Mobile-first, readable, light and dark mode.
2. **Deploy:** GitHub Actions workflow builds `app/` and deploys to GitHub Pages.
3. **Tune:** review a few days of `report.json` and results; adjust rules and weights.

## Known issues

- Indian Express returns HTTP 403 when hit several times in a few minutes; fine at hourly cadence, watch `report.json`.
- Tail of the list can include weak 1–2 source stories; tune via rules.

## Conventions

- Run `npm test` in `fetcher/` before committing pipeline changes.
- Keep tuning values in config (`sources.json`, `rules.js`, `DEFAULTS`), not scattered in code.
