# Daily Brief

A small installable reading app. Every 8 hours it takes the top 30 stories from The Hindu's RSS feeds and turns each one into a short, original summary, with a backstory, why it matters, 3 to 5 vocabulary words and a cover photo from Unsplash. Every story links to the original article on The Hindu.

- **Home:** story cards with picture, emoji, title, section and reading time, section filter chips, and "Updated at 08:00 AM".
- **Reader:** a distraction-free column (Source Serif 4, 20px, line-height 1.7): cover photo, title, summary, Backstory box, Why it matters, vocabulary cards and "Read full article on The Hindu →". Vocabulary words are highlighted in the text; tap one to see its meaning. The header hides while you scroll down, a thin bar shows reading progress, and light and dark mode follow your phone (with a toggle on the home screen).
- **Installable and offline:** add it to your home screen; the latest edition stays readable without a connection.

Daily Brief is separate from Shortly (the rest of this repository). Shortly uses no AI; Daily Brief uses an LLM by design.

## How it works

```
Cloudflare Worker (free plan)
  cron 18:30, 02:30, 10:30 UTC (00:00, 08:00, 16:00 IST)
     read 6 RSS feeds → remove duplicates → pick the top 30 → save a job in KV
  cron every 5 minutes
     for the next 4 stories: read the article (or the RSS description) →
     LLM writes the summary → check it → find an Unsplash photo
     when all 30 are done: publish the edition to KV
  GET /api/latest → the latest edition (JSON)

Cloudflare Pages
  the app (Vite + plain JavaScript), reads /api/latest
```

The work is split into 5-minute steps because the Workers free plan allows 50 outbound requests per run. An edition takes about 40 minutes to build and appears all at once. If a run fails (feeds down, LLM errors, fewer than 10 good stories, or no finish within 4 hours), the previous edition stays live.

### Rules the code follows

- **No full article text is stored or shown.** The article text is used once, in memory, to write the summary, then thrown away. Only the summary, backstory, vocabulary and link are saved.
- **Original wording.** The prompt asks for the model's own words. The Worker also checks each summary: if any 8 words in a row match the source, the story is sent back once to be reworded, and dropped if it fails again.
- **No made-up facts.** The model may use only facts from the source text, and writes less when the source is short.
- **Every story links to The Hindu.**
- **Paywalls are respected.** If a page is marked as premium (`isAccessibleForFree: false`), the summary is written from the RSS description only. The Worker also follows The Hindu's `robots.txt`. If robots.txt can't be read, only RSS descriptions are used.
- **No Hindu images or logo.** Pictures come from Unsplash, with the photographer credited; otherwise the app shows a coloured gradient with the story's emoji.
- **AI is labelled.** Each story says it was written with AI from The Hindu's report.

## What you need

- A free [Cloudflare account](https://dash.cloudflare.com/sign-up).
- [Node.js](https://nodejs.org) 20 or newer.
- An API key for an LLM: [Anthropic](https://console.anthropic.com) (default), OpenAI or Google Gemini.
- Optional: an [Unsplash developer](https://unsplash.com/developers) access key for photos.

## Set up and deploy

### 1. Get your keys

1. **LLM key.** For Anthropic: sign in to the [Claude Console](https://console.anthropic.com), open **API keys** and create one. For OpenAI or Gemini, create a key in their dashboards.
2. **Unsplash key (optional).** At [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications), create an application, then copy its **Access Key**. New apps get 50 requests per hour ("demo"). Each edition needs about 30, so it fits, but apply for production access (5,000 per hour) from the same page once the app is live. If the limit runs out mid-edition, the remaining stories use the gradient fallback.

Keep the keys private: they only go into Cloudflare as secrets (step 2.4), never into a file in this repository.

### 2. Deploy the Worker

```bash
cd daily-brief/worker
npm install
npx wrangler login
```

1. **Create the storage (KV namespace):**

   ```bash
   npx wrangler kv namespace create BRIEF
   ```

   Copy the `id` it prints into `wrangler.toml`, replacing `REPLACE_WITH_YOUR_KV_NAMESPACE_ID`.

2. **Choose the model** in `wrangler.toml` under `[vars]`:
   - Anthropic (default): `LLM_PROVIDER = "anthropic"`, `LLM_MODEL = "claude-opus-5-5"`.
   - OpenAI: `LLM_PROVIDER = "openai"` and set `LLM_MODEL` to a chat model name from your account. `LLM_BASE_URL` also lets you use any OpenAI-compatible service.
   - Gemini: `LLM_PROVIDER = "gemini"` and set `LLM_MODEL` to a Gemini model name.

3. **Deploy:**

   ```bash
   npx wrangler deploy
   ```

   It prints your Worker's address, like `https://daily-brief.<your-subdomain>.workers.dev`.

4. **Add the secrets** (each command asks you to paste the value):

   ```bash
   npx wrangler secret put LLM_API_KEY
   npx wrangler secret put UNSPLASH_ACCESS_KEY
   npx wrangler secret put RUN_TOKEN
   ```

   `RUN_TOKEN` is optional: any long random string. It lets you start an edition by hand.

5. **Make the first edition now** instead of waiting for the next 8-hour slot:

   ```bash
   curl -X POST -H "Authorization: Bearer YOUR_RUN_TOKEN" https://daily-brief.<your-subdomain>.workers.dev/api/run
   ```

   Then watch progress at `https://daily-brief.<your-subdomain>.workers.dev/api/status`. After about 40 minutes, `/api/latest` returns the edition. To see what the Worker is doing, run `npx wrangler tail`.

### 3. Deploy the app on Cloudflare Pages

**From GitHub (updates on every push):**

1. In the Cloudflare dashboard, open **Workers & Pages → Create → Pages → Connect to Git** and pick this repository.
2. Set:
   - **Root directory:** `daily-brief/app`
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
   - **Environment variable:** `VITE_API_URL` = `https://daily-brief.<your-subdomain>.workers.dev/api/latest`
3. Save and deploy. The app is at `https://<project>.pages.dev`.

**Or from your computer:**

```bash
cd daily-brief/app
npm install
VITE_API_URL=https://daily-brief.<your-subdomain>.workers.dev/api/latest npm run build
npx wrangler pages deploy dist --project-name daily-brief
```

### 4. Install it on your phone

Open the Pages address in Chrome (Android) and choose **Install app**, or in Safari (iPhone) tap **Share → Add to Home Screen**.

That's all. From now on, new editions arrive at 12:00 AM, 8:00 AM and 4:00 PM IST with no manual steps.

## Run it locally

**The app, with a sample edition:**

```bash
cd daily-brief/app
npm install
npm run dev
```

Open the address it prints. In development, `/api/latest` serves `dev/sample-edition.json`, a short set of explainers clearly marked "Sample". It is not real news and is never included in a build.

**The Worker, for real:**

```bash
cd daily-brief/worker
cp ../.env.example .dev.vars     # then fill in your keys
npm run dev
```

In another terminal, start an edition and process it step by step:

```bash
curl "http://localhost:8787/__scheduled?cron=30+18,2,10+*+*+*"
```

```bash
curl "http://localhost:8787/__scheduled?cron=*/5+*+*+*+*"
```

Repeat the second command until `http://localhost:8787/api/status` shows `"running": false`. Then `http://localhost:8787/api/latest` has the edition. This uses your real keys and the real feeds.

**Tests** (no network or keys needed):

```bash
cd daily-brief/worker && npm test
```

```bash
cd daily-brief/app && npm test
```

GitHub Actions runs both on every change to `daily-brief/` ([workflow](../.github/workflows/daily-brief-test.yml)).

## Settings

Worker variables (in `wrangler.toml` `[vars]`, or as secrets):

| Name | What it does | Default |
|---|---|---|
| `LLM_API_KEY` | Secret. Your LLM provider's key. | required |
| `UNSPLASH_ACCESS_KEY` | Secret. Unsplash access key. Without it, stories use gradients. | none |
| `LLM_PROVIDER` | `anthropic`, `openai` or `gemini` | `anthropic` |
| `LLM_MODEL` | Model name. Required for openai and gemini. | `claude-opus-5-5` |
| `LLM_EFFORT` | Anthropic only: `low` to `max`. Higher is slower and costs more. | `low` |
| `LLM_BASE_URL` | openai only: an OpenAI-compatible endpoint | OpenAI |
| `STORIES_PER_RUN` | Stories written per 5-minute run | `4` |
| `RUN_TOKEN` | Secret. Enables `POST /api/run`. | none |

Feeds, section quotas (National 8, World 6, Business 5, Science 4, Sport 3, Editorial 4) and limits are in [`worker/src/config.js`](worker/src/config.js). The prompt is in [`worker/src/llm.js`](worker/src/llm.js).

App variable: `VITE_API_URL`, the full URL of `/api/latest`, set at build time.

## API

`GET /api/latest` returns:

```json
{
  "edition": "2026-12-08T02:30:00.000Z",
  "updatedAt": "2026-12-08T02:30:00.000Z",
  "generatedAt": "2026-12-08T03:10:00.000Z",
  "source": "The Hindu",
  "sections": ["National", "World", "Business", "Science", "Sport", "Editorial"],
  "stories": [{
    "id": "k3j9x1",
    "title": "...", "emoji": "🌧️", "section": "National",
    "url": "https://www.thehindu.com/...",
    "summary": "150–250 words, paragraphs separated by blank lines",
    "backstory": "3–4 sentences",
    "why_it_matters": "1 sentence",
    "vocabulary": [{ "word": "...", "meaning": "...", "example": "..." }],
    "image_keyword": "monsoon clouds",
    "image": { "url": "...", "thumb": "...", "color": "#7d8fa1", "alt": "...",
               "credit": { "name": "...", "link": "..." }, "unsplash": "..." },
    "publishedAt": "ISO date", "premium": false
  }]
}
```

`image` is `null` when there is no photo. `GET /api/status` shows a running edition's progress.

## Costs and limits

- **Cloudflare:** the free plan covers it: 2 cron triggers, about 300 Worker runs a day, about 30 KV writes a day, and Pages hosting.
- **LLM:** 90 stories a day (30 × 3 editions), plus a retry now and then. With `claude-opus-5-5` at `low` effort, a story costs roughly $0.02–0.04, so about $2–3 a day (an estimate: it depends on article length). For a much cheaper run, set `LLM_MODEL = "claude-haiku-5-5"` (about 1/40 of the price), at some cost in writing quality. Set a monthly spend limit in your provider's console.
- **Free-plan CPU time:** each Worker run may use only 10 ms of CPU. Reading 4 article pages normally fits. If `npx wrangler tail` shows "exceeded CPU" errors, set `STORIES_PER_RUN = "2"` (editions then take about 80 minutes) or move to Workers Paid ($5 a month).

## Things to know

- **Feed addresses.** National, World, Business and Science are known to work. Sport (`/sport/feeder/default.rss`) and Editorial (`/opinion/editorial/feeder/default.rss`) follow The Hindu's usual pattern but haven't been tested from Cloudflare. If a section never shows up, check [thehindu.com/rssfeeds](https://www.thehindu.com/rssfeeds/) and update `worker/src/config.js`. A dead feed doesn't stop an edition; its quota goes to other sections.
- **Short sources.** When only an RSS description is available (premium stories, blocked pages), summaries are shorter than 150 words rather than padded with guesses.
- **Check The Hindu's terms** before you share the app publicly. It's built to link to the source and not copy it, but how you may use a publisher's feeds is up to the publisher.
- **AI can still make mistakes.** The prompt and checks reduce them; each story points readers to the original.
