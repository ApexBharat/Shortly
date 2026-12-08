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
  // Stories handled per processor run. Each story uses up to 5 subrequests
  // (article, LLM, LLM retry, photo search, photo download ping); the free
  // plan allows 50 per run. Override with the STORIES_PER_RUN variable.
  storiesPerRun: 4,
  // An edition is published only if at least this many stories succeeded;
  // otherwise the previous edition stays live.
  minStories: 10,
  // A job that hasn't finished after this long is dropped.
  jobTimeoutHours: 4,
  // Article text sent to the LLM is capped (words). Never stored.
  maxSourceWords: 1500,
  // Below this many words the article counts as thin and only the RSS
  // description is used.
  minArticleWords: 120,
  // Originality: any run of this many words copied from the source fails.
  ngram: 8,
  userAgent: 'DailyBriefBot/1.0 (+https://github.com/ApexBharat/shortly/tree/main/daily-brief)',
};

// Cron expressions from wrangler.toml. The first starts a new edition at
// 00:00, 08:00 and 16:00 IST; the second advances the running job.
export const START_CRON = '30 18,2,10 * * *';
export const PROCESS_CRON = '*/5 * * * *';

export const KEYS = { latest: 'edition:latest', job: 'job:current' };
