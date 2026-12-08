// All tuning lives here. Feed URLs follow The Hindu's pattern at
// https://www.thehindu.com/rssfeeds/ — check them there if a section goes empty.
export const FEEDS = [
  { section: 'National', url: 'https://www.thehindu.com/news/national/feeder/default.rss', quota: 8 },
  { section: 'World', url: 'https://www.thehindu.com/news/international/feeder/default.rss', quota: 6 },
  { section: 'Business', url: 'https://www.thehindu.com/business/feeder/default.rss', quota: 5 },
  { section: 'Science', url: 'https://www.thehindu.com/sci-tech/science/feeder/default.rss', quota: 4 },
  { section: 'Sport', url: 'https://www.thehindu.com/sport/feeder/default.rss', quota: 3 },
  { section: 'Editorial', url: 'https://www.thehindu.com/opinion/editorial/feeder/default.rss', quota: 4 },
];

export const SITE = 'https://www.thehindu.com';

export const DEFAULTS = {
  topStories: 30,
  // Only stories from the last N hours are considered.
  maxAgeHours: 24,
  // An edition is published only if at least this many stories pass the
  // checks; otherwise the previous edition stays live.
  minStories: 10,
  // Stop starting new stories after this many minutes and publish what is
  // done (the job itself is cut off at 300 minutes).
  timeBudgetMinutes: 200,
  // Article text given to the model is capped (words). Never stored.
  maxSourceWords: 900,
  // Below this many words the article counts as thin and only the RSS
  // description is used.
  minArticleWords: 120,
  // Originality: any run of this many words copied from the source fails.
  ngram: 8,
  // Attempts per story (the later ones get the reason the last one failed).
  attempts: 2,
  userAgent: 'DailyBriefBot/1.0 (+https://github.com/ApexBharat/shortly/tree/main/daily-brief)',
};

// The open model that writes the summaries. It runs inside the GitHub
// Actions job (no API). Qwen3 4B Instruct 2507, Apache-2.0 licence.
export const MODEL = {
  url: 'https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
  file: 'Qwen3-4B-Instruct-2507-Q4_K_M.gguf',
  contextSize: 4096,
  maxTokens: 1100,
  temperature: 0.4,
};

// New editions at 00:00, 08:00 and 16:00 IST.
export const SLOT_HOURS_IST = [0, 8, 16];

// Where the published edition lives (the app reads the same file).
export const EDITION_URL = 'https://raw.githubusercontent.com/ApexBharat/shortly/brief-data/edition.json';
