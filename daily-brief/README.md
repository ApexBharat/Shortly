# Daily Brief

A small installable reading app. Three times a day it takes the top 30 stories from The Hindu's RSS feeds and turns each one into a short, original summary (about 40–80 words), with a line of backstory, why it matters, and 3 to 5 vocabulary words. Every story links to the full article on The Hindu.

**No outside APIs and no keys.** The summaries are written by a free, open-source language model that runs inside a GitHub Actions job. The app is hosted on GitHub Pages next to Shortly. Nothing to sign up for and nothing to pay.

**Open the app:** https://apexbharat.github.io/Shortly/brief/ (once the first edition is published; install it from the browser).

- **Home:** story cards with cover, emoji, title, section and reading time, section filter chips, and "Updated at 08:00 AM".
- **Reader:** a distraction-free column (Source Serif 4, 20px, line-height 1.7): cover, title, summary, Backstory box, Why it matters, vocabulary cards and "Read full article on The Hindu →". Vocabulary words are highlighted in the text; tap one to see its meaning. The header hides while you scroll down, a thin bar shows reading progress, and light and dark mode follow your phone (with a toggle on the home screen).
- **Installable and offline:** add it to your home screen; the latest edition stays readable without a connection.

Daily Brief is separate from Shortly (the rest of this repository). Shortly uses no AI; Daily Brief uses an open model that runs on GitHub's machine.

## How it works

```
GitHub Actions: .github/workflows/daily-brief.yml (hourly check)
  is a new edition due? (00:00, 08:00, 16:00 IST)  ── no ──> stop
  read 6 RSS feeds → remove duplicates → pick the top 30 by section
  for each story:
     the open model reads the headline and RSS description (never the
       article page) and writes title, summary, backstory, why it matters,
       vocabulary as JSON (a grammar forces valid JSON)
     check it; if a check fails, retry once with the reason; else drop it
  publish edition.json to the `brief-data` branch

GitHub Pages: https://apexbharat.github.io/Shortly/brief/
  the app (Vite + plain JavaScript) reads edition.json from `brief-data`
```

- **The model:** [Qwen3 4B Instruct 2507](https://huggingface.co/Qwen/Qwen3-4B-Instruct-2507) (Apache-2.0 licence), 4-bit GGUF file (about 2.5 GB), run with [node-llama-cpp](https://node-llama-cpp.withcat.ai) on the runner's CPU. The job downloads the file from Hugging Face on its first run and keeps it in the Actions cache after that. It is set in [`builder/src/config.js`](builder/src/config.js) (`MODEL`).
- **Timing:** each story takes about 1–2 minutes on GitHub's free 4-core runner, so an edition takes roughly 30–60 minutes. If it's taking too long, the job stops starting new stories after 200 minutes and publishes what's done.
- **If a run fails** (feeds down, fewer than 10 stories pass the checks, or the job errors), nothing is published and the previous edition stays live.

### Rules the code follows

- **Only the RSS description is used.** The Hindu marks its article pages as paywalled (`isAccessibleForFree: false`; every page tested had it), so the job never downloads them. The model works from the headline and the short description The Hindu publishes in its RSS feed. That is why summaries are short; stories whose description is too short to summarise (under 12 words) are skipped.
- **Original wording.** The prompt asks for the model's own words. Each answer is checked: if any 8 words in a row match the source, the story is sent back once to be reworded, and dropped if it fails again.
- **No made-up details.** Small models sometimes fill gaps from memory, so every number, and every name in the summary and "why it matters", must appear in the headline or description (spelling variants and titles like "Prime Minister" are allowed). If not, the story is retried with the reason, then dropped. Summaries over 120 words are rejected too, since they could only be padded.
- **Every story links to The Hindu.**
- **No Hindu images or logo.** Covers are drawn by the app from the section's colours and the story's emoji.
- **AI is labelled.** Each story says it was written by an open-source AI model and can contain mistakes.

## Setup

Already done in this repository:

1. **Edition job:** `.github/workflows/daily-brief.yml` runs on its own. It needs no secrets; it publishes with the workflow's built-in token.
2. **App:** `.github/workflows/deploy-app.yml` builds Shortly and Daily Brief together and deploys them to GitHub Pages whenever either app changes on `main`.

To get the first edition without waiting for the next slot: open the repository's **Actions** tab, choose **Daily Brief edition**, click **Run workflow**, tick **force**, and run it. Within about an hour the app shows the edition.

### Run it on your own computer

**The app, with a sample edition:**

```bash
cd daily-brief/app
npm install
npm run dev
```

Open the address it prints. In development, the app reads `dev/sample-edition.json`, a short set of explainers clearly marked "Sample". It is not real news and is never included in a build.

**A real edition:** download the model file (about 2.5 GB) from the address in `builder/src/config.js` into `daily-brief/builder/models/`, then:

```bash
cd daily-brief/builder
npm install
node src/cli.js build --model models/Qwen3-4B-Instruct-2507-Q4_K_M.gguf --out out --limit 3
```

`out/edition.json` is the edition and `out/report.json` says which stories passed and why others were dropped. Leave out `--limit 3` for all 30.

**Tests** (no network or model needed):

```bash
cd daily-brief/builder && npm test
```

```bash
cd daily-brief/app && npm test
```

GitHub Actions runs both on every change to `daily-brief/` ([workflow](../.github/workflows/daily-brief-test.yml)). A push of builder changes to a branch other than `main` also runs a 6-story trial with the real model; its stories are printed in the run log and it is never published.

## Settings

All in [`builder/src/config.js`](builder/src/config.js):

| Setting | What it does | Default |
|---|---|---|
| `FEEDS` | Feed URLs and how many stories each section gets | National 8, World 6, Business 5, Science 4, Sport 3, Editorial 4 |
| `MODEL.url`, `MODEL.file` | Which open model to download and use (any GGUF chat model works) | Qwen3 4B Instruct 2507, Q4_K_M |
| `MODEL.temperature`, `maxTokens` | Writing randomness and answer length | 0.4, 700 |
| `DEFAULTS.minStories` | Fewest stories for an edition to be published | 10 |
| `DEFAULTS.timeBudgetMinutes` | Stop starting new stories after this long | 200 |
| `DEFAULTS.minDescriptionWords` | Skip stories whose RSS description is shorter | 12 |
| `SLOT_HOURS_IST` | When editions are due | 0, 8, 16 |

The prompt is in [`builder/src/prompt.js`](builder/src/prompt.js) and the checks in [`builder/src/checks.js`](builder/src/checks.js).

## edition.json

Published at `https://raw.githubusercontent.com/ApexBharat/shortly/brief-data/edition.json`:

```json
{
  "edition": "2026-12-08T02:37:00.000Z",
  "slot": "2026-12-08T02:30:00.000Z",
  "updatedAt": "2026-12-08T02:37:00.000Z",
  "generatedAt": "2026-12-08T03:40:00.000Z",
  "source": "The Hindu",
  "sections": ["National", "World", "Business", "Science", "Sport", "Editorial"],
  "stories": [{
    "id": "k3j9x1",
    "title": "...", "emoji": "🌧️", "section": "National",
    "url": "https://www.thehindu.com/...",
    "summary": "about 40–80 words",
    "backstory": "1–2 sentences",
    "why_it_matters": "1 sentence",
    "vocabulary": [{ "word": "...", "meaning": "...", "example": "..." }],
    "image_keyword": "monsoon clouds",
    "publishedAt": "ISO date"
  }]
}
```

`report.json` on the same branch lists each story's result.

## Things to know

- **Update times aren't exact.** GitHub runs scheduled jobs late and irregularly (Shortly's hourly job has fired only every 5 to 13 hours at times). The job checks hourly and builds as soon as it runs after a slot starts, then the edition takes 30–60 minutes to write. "Updated at" shows when the build started. For punctual editions, an outside timer would have to start the workflow, which this setup avoids.
- **Writing quality.** A 4B model running on a CPU writes plainer prose than large hosted models, and it sometimes fails the checks; those stories are dropped, so an edition can have fewer than 30. You can try a larger model in `MODEL` (slower) if GitHub's runner keeps up.
- **Feed addresses.** National, World, Business and Science are known to work from GitHub. Sport (`/sport/feeder/default.rss`) and Editorial (`/opinion/editorial/feeder/default.rss`) follow The Hindu's usual pattern. `report.json` shows how many items each feed gave; if one shows "failed", check [thehindu.com/rssfeeds](https://www.thehindu.com/rssfeeds/) and update `builder/src/config.js`. A dead feed doesn't stop an edition; its share goes to other sections.
- **Why not longer summaries?** Longer ones would need the article text, which The Hindu marks as paywalled. If you ever want them, the builder would have to read the article pages; that was ruled out on purpose.
- **Check The Hindu's terms** before you share the app widely. It links to the source and doesn't copy it, but how you may use a publisher's feeds is up to the publisher.
