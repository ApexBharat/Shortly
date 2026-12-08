import { DEFAULTS, FEEDS, KEYS, SITE } from './config.js';
import { fetchFeed } from './rss.js';
import { dedupe, pickTop } from './select.js';
import { loadRobots, sourceText } from './article.js';
import { SYSTEM_PROMPT, callLlm, parseJson, userPrompt, validateStory } from './llm.js';
import { copiedPhrases } from './originality.js';
import { findPhoto } from './images.js';

export function settings(env) {
  const n = Number(env.STORIES_PER_RUN);
  return { ...DEFAULTS, storiesPerRun: Number.isInteger(n) && n > 0 ? n : DEFAULTS.storiesPerRun };
}

function storyId(url) {
  let h = 2166136261;
  for (let i = 0; i < url.length; i += 1) {
    h ^= url.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// Step 1 (start cron): read the feeds, pick the top stories, save a job.
export async function startEdition({ env, fetchImpl = fetch, now = Date.now(), log = console.log }) {
  const config = settings(env);
  const results = await Promise.allSettled(FEEDS.map((f) => fetchFeed(f, fetchImpl, config.userAgent)));
  const items = [];
  results.forEach((r, i) => {
    if (r.status === 'fulfilled') items.push(...r.value);
    else log(`feed failed: ${FEEDS[i].section}: ${r.reason?.message}`);
  });
  const picked = pickTop(dedupe(items), FEEDS, config, now);
  if (picked.length < config.minStories) {
    log(`only ${picked.length} stories found; keeping the previous edition`);
    return null;
  }
  const robots = await loadRobots(SITE, fetchImpl, config.userAgent);
  if (!robots) log('robots.txt unavailable: using RSS descriptions only');
  const job = {
    id: new Date(now).toISOString(),
    startedAt: new Date(now).toISOString(),
    robots,
    queue: picked,
    cursor: 0,
    done: [],
    failed: [],
    photosLimited: false,
  };
  await env.BRIEF.put(KEYS.job, JSON.stringify(job));
  log(`edition ${job.id}: ${picked.length} stories queued`);
  return job;
}

async function writeStory(story, { env, fetchImpl, robots, config }) {
  const source = await sourceText(story, { fetchImpl, robots, config });
  let feedback = '';
  let lastError;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const text = await callLlm({ env, fetchImpl, system: SYSTEM_PROMPT, user: userPrompt(story, source, feedback) });
      const s = validateStory(parseJson(text));
      const copied = copiedPhrases(`${s.title} ${s.summary} ${s.backstory} ${s.why_it_matters}`, source.text, config.ngram);
      if (copied.length) throw new Error(`these phrases were copied word for word from the source; reword them: "${copied.slice(0, 3).join('", "')}"`);
      return { story: s, premium: source.premium };
    } catch (err) {
      lastError = err;
      feedback = `Your previous answer was rejected: ${err.message}. Write it again following every rule.`;
    }
  }
  throw lastError;
}

// Step 2 (processor cron, every 5 minutes): handle the next few stories.
// Publishes when the queue is done. Returns a short status string.
export async function processEdition({ env, fetchImpl = fetch, now = Date.now(), log = console.log }) {
  const config = settings(env);
  const job = await env.BRIEF.get(KEYS.job, 'json');
  if (!job) return 'idle';
  if (now - Date.parse(job.startedAt) > config.jobTimeoutHours * 3600e3) {
    await env.BRIEF.delete(KEYS.job);
    log(`edition ${job.id} timed out; keeping the previous edition`);
    return 'timed-out';
  }
  const end = Math.min(job.cursor + config.storiesPerRun, job.queue.length);
  for (let i = job.cursor; i < end; i += 1) {
    const item = job.queue[i];
    try {
      const { story, premium } = await writeStory(item, { env, fetchImpl, robots: job.robots, config });
      let photo = null;
      if (!job.photosLimited) {
        const found = await findPhoto(story.image_keyword, { env, fetchImpl });
        photo = found.photo;
        if (found.limited) job.photosLimited = true;
      }
      job.done.push({
        id: storyId(item.url),
        ...story,
        section: item.section,
        url: item.url,
        publishedAt: item.publishedAt,
        premium,
        image: photo,
      });
    } catch (err) {
      job.failed.push({ url: item.url, error: String(err.message || err).slice(0, 300) });
      log(`story failed: ${item.url}: ${err.message}`);
    }
  }
  job.cursor = end;
  // A new edition may have started while this run worked (the start and
  // processor crons share some minutes). If so, leave the new job alone.
  const current = await env.BRIEF.get(KEYS.job, 'json');
  if (current?.id !== job.id) return 'superseded';
  if (job.cursor < job.queue.length) {
    await env.BRIEF.put(KEYS.job, JSON.stringify(job));
    return `progress ${job.cursor}/${job.queue.length}`;
  }
  await env.BRIEF.delete(KEYS.job);
  if (job.done.length < config.minStories) {
    log(`edition ${job.id}: only ${job.done.length} stories succeeded; keeping the previous edition`);
    return 'kept-previous';
  }
  const edition = {
    edition: job.id,
    generatedAt: new Date(now).toISOString(),
    updatedAt: job.startedAt,
    source: 'The Hindu',
    sections: [...new Set(job.done.map((s) => s.section))],
    stories: job.done,
  };
  await env.BRIEF.put(KEYS.latest, JSON.stringify(edition));
  log(`edition ${job.id} published: ${job.done.length} stories, ${job.failed.length} failed`);
  return 'published';
}
