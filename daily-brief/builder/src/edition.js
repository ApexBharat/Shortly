import { DEFAULTS, FEEDS, SITE } from './config.js';
import { fetchFeed } from './rss.js';
import { dedupe, pickTop } from './select.js';
import { loadRobots, sourceText } from './article.js';
import { SYSTEM_PROMPT, userPrompt } from './prompt.js';
import { checkStory } from './checks.js';
import { currentSlot } from './slots.js';

export function storyId(url) {
  let h = 2166136261;
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function parseJson(text) {
  const t = String(text).trim();
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('the answer was not a JSON object');
  return JSON.parse(t.slice(start, end + 1));
}

async function writeStory(item, source, { writer, config }) {
  let feedback = '';
  let lastError;
  for (let attempt = 0; attempt < config.attempts; attempt += 1) {
    try {
      const text = await writer.write(SYSTEM_PROMPT, userPrompt(item, source, feedback));
      return checkStory(parseJson(text), `${item.title}\n${source.text}`, config.ngram);
    } catch (err) {
      lastError = err;
      feedback = `Your previous answer was rejected because ${err.message}. Write it again and follow every rule.`;
    }
  }
  throw lastError;
}

// Builds one edition. Returns { edition, report }; edition is null when
// too few stories passed, so the previous edition stays live.
export async function buildEdition({ writer, fetchImpl = fetch, now = Date.now, log = console.log, config: overrides = {} }) {
  const config = { ...DEFAULTS, ...overrides };
  const started = now();
  const results = await Promise.allSettled(FEEDS.map((f) => fetchFeed(f, fetchImpl, config.userAgent)));
  const items = [];
  const report = { feeds: {}, stories: [] };
  results.forEach((r, i) => {
    report.feeds[FEEDS[i].section] = r.status === 'fulfilled' ? r.value.length : `failed: ${r.reason?.message}`;
    if (r.status === 'fulfilled') items.push(...r.value);
  });
  let queue = pickTop(dedupe(items), FEEDS, config, started);
  if (config.limit) queue = queue.slice(0, config.limit);
  const needed = config.limit ? Math.min(config.limit, config.minStories) : config.minStories;
  log(`${items.length} feed items, ${queue.length} picked`);
  if (queue.length < needed) return { edition: null, report: { ...report, reason: 'too few stories in the feeds' } };

  const robots = await loadRobots(SITE, fetchImpl, config.userAgent);
  log(robots ? `robots.txt: ${robots.length} rules for us` : 'robots.txt unavailable: using RSS descriptions only');

  const done = [];
  for (const [i, item] of queue.entries()) {
    if (now() - started > config.timeBudgetMinutes * 60e3) {
      log(`time budget reached after ${i} stories`);
      break;
    }
    const t0 = now();
    const source = await sourceText(item, { fetchImpl, robots, config });
    try {
      const story = await writeStory(item, source, { writer, config });
      done.push({ id: storyId(item.url), ...story, section: item.section, url: item.url, publishedAt: item.publishedAt, premium: source.premium });
      report.stories.push({ url: item.url, ok: true, from: source.from, why: source.reason, seconds: Math.round((now() - t0) / 1000) });
      log(`[${i + 1}/${queue.length}] ok (${source.from}: ${source.reason}, ${Math.round((now() - t0) / 1000)}s) ${story.title}`);
    } catch (err) {
      report.stories.push({ url: item.url, ok: false, from: source.from, why: source.reason, error: String(err.message || err).slice(0, 300) });
      log(`[${i + 1}/${queue.length}] dropped (${source.from}: ${source.reason}): ${item.title}: ${err.message}`);
    }
  }
  if (done.length < needed) return { edition: null, report: { ...report, reason: `only ${done.length} stories passed the checks` } };
  const edition = {
    edition: new Date(started).toISOString(),
    slot: currentSlot(started),
    updatedAt: new Date(started).toISOString(),
    generatedAt: new Date(now()).toISOString(),
    source: 'The Hindu',
    sections: FEEDS.map((f) => f.section).filter((s) => done.some((d) => d.section === s)),
    stories: done,
  };
  return { edition, report };
}
