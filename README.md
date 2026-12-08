# Shortly

A news app that shows only the news worth knowing from the last 24 hours: what's happening across India and the world, without the crime, accidents and gossip that fill most news feeds.

Shortly finds and ranks the news itself. No AI service or paid news API is involved.

**Open the app:** https://apexbharat.github.io/Shortly/ (install it to your home screen from the browser).

## How it works

1. **Collect.** Every hour, a GitHub Actions job reads RSS feeds from credible outlets listed in [`fetcher/sources.json`](fetcher/sources.json). Only items from the last 24 hours are kept.
2. **Filter out noise.** Crime, accident, tragedy and gossip stories are dropped using the word lists in [`fetcher/src/rules.js`](fetcher/src/rules.js). A noisy story still gets through if many outlets cover it (a major disaster is national news).
3. **Find the important stories.** Headlines that report the same event are grouped together. A story covered by many trusted outlets ranks higher, and fresher stories rank above older ones.
4. **Keep a balanced mix.** Each category has a cap (politics at most 20%), so economy, science and tech, environment, governance, health, education, sports and world news all get space.
5. **Publish.** The top 30 stories are written to `data/news.json` on the `data` branch, which the app reads.

## Run the fetcher locally

```bash
cd fetcher
npm install
npm test
npm run fetch        # writes ../data/news.json and ../data/report.json
```

## Run the app locally

```bash
cd app
npm install
npm run dev          # http://localhost:5173, reads the live news.json
npm run build && npm run preview   # production build with offline support
```

Swipe up and down (or use the arrow keys) to move between stories. Tap a category to filter. The app works offline and can be installed to the home screen.

## Deploy

`.github/workflows/deploy-app.yml` tests and builds `app/` and publishes it to GitHub Pages whenever `app/` changes on `main` (or run it by hand from the Actions tab). The repository's Pages source must be set to GitHub Actions.

## Tuning

- Add or remove outlets, or change their trust `weight`, in `fetcher/sources.json`.
- Change what counts as noise, or the category keywords, in `fetcher/src/rules.js`.
- Change the number of stories, category caps or how strictly headlines are grouped in `DEFAULTS` in `fetcher/src/pipeline.js`.

## Daily Brief

[`daily-brief/`](daily-brief/) is a separate app in this repository: news summaries with backstory and vocabulary, built from The Hindu's top stories three times a day by an open-source model that runs in GitHub Actions (no outside APIs or keys). It's at https://apexbharat.github.io/Shortly/brief/. See [its README](daily-brief/README.md) for setup.
