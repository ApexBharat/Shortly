// Turn raw feed items into a short, balanced list of the day's important stories.
import { NOISE_WORDS, NOISE_URL_PARTS, CATEGORY_WORDS } from './rules.js';

export const DEFAULTS = {
  windowHours: 24,
  maxStories: 30,
  similarity: 0.32,          // TF-IDF cosine needed to call two headlines "the same story"
  noiseOverrideSources: 6,   // a noisy story covered by this many outlets is national news: keep it
  categoryCap: {             // max share of the final list per category
    politics: 0.15, world: 0.3, sports: 0.1, default: 0.25,
  },
  // Informative stories (the kind a good newspaper's inside pages are full of) are usually
  // reported by one outlet, so they can't win on coverage. Reserve part of the list for them.
  learningCategories: ['science-tech', 'environment', 'health', 'education'],
  learningShare: 0.34,       // ~10 of 30 stories
  learningEvery: 3,          // in the final order, at least one of every 3 cards is a learning story
  freshnessHalfLifeHours: 12,
  foreignOnlyFactor: 0.6,    // world story no Indian outlet covered: likely less relevant to Indian readers
  topicSimilarity: 0.18,     // looser than `similarity`: different articles on the same broad topic
  maxPerTopic: 2,            // e.g. at most 2 stories about the same Bill
  trendingMinStories: 3,     // a headline word in this many stories counts as a trending topic
  summaryWords: 60,
};

// ---------- word matching ----------

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function buildMatcher(words) {
  const sensitive = words.filter((w) => /[A-Z]/.test(w));
  const insensitive = words.filter((w) => !/[A-Z]/.test(w));
  const re = (list, flags) =>
    list.length ? new RegExp(`(?<![\\w-])(?:${list.map(escape).join('|')})(?![\\w-])`, flags) : null;
  const s = re(sensitive, 'g');
  const i = re(insensitive, 'gi');
  return (text) => {
    const hits = [];
    if (s) hits.push(...(text.match(s) || []));
    if (i) hits.push(...(text.match(i) || []).map((h) => h.toLowerCase()));
    return hits;
  };
}

const noiseMatcher = buildMatcher(NOISE_WORDS);
const categoryMatchers = Object.fromEntries(
  Object.entries(CATEGORY_WORDS).map(([cat, words]) => [cat, buildMatcher(words)]),
);

// ---------- per-item steps ----------

export function isNoise(item) {
  const url = (item.link || '').toLowerCase();
  if (NOISE_URL_PARTS.some((p) => url.includes(p))) return true;
  // Headline carries the signal; the summary often mentions incidental words.
  return noiseMatcher(item.title).length > 0 || noiseMatcher(item.summary.slice(0, 160)).length > 1;
}

export function classify(item) {
  const text = `${item.title} ${item.title} ${item.summary.slice(0, 300)}`; // headline counts double
  let best = null;
  let bestScore = 0;
  for (const [cat, match] of Object.entries(categoryMatchers)) {
    const score = match(text).length;
    if (score > bestScore) { best = cat; bestScore = score; }
  }
  let cat = (bestScore >= 2 || (bestScore === 1 && !item.categoryHint))
    ? best
    : item.categoryHint || best || (item.region === 'world' ? 'world' : 'india');
  // 'politics' and 'governance' mean India's; another country's election or law is world news.
  if ((cat === 'politics' || cat === 'governance') && item.region === 'world') cat = 'world';
  return cat;
}

export function truncateWords(text, n) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= n) return words.join(' ');
  const cut = words.slice(0, n).join(' ');
  const lastStop = cut.lastIndexOf('. ');
  return lastStop > cut.length * 0.6 ? cut.slice(0, lastStop + 1) : `${cut}…`;
}

export function canonicalUrl(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    [...u.searchParams.keys()].forEach((k) => { if (/^(utm_|ref|cmp|from|ito|fbclid)/i.test(k)) u.searchParams.delete(k); });
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}${u.search}`;
  } catch { return url; }
}

// ---------- clustering ----------

const STOP = new Set(('a an the and or but of to in on at for from by with as is are was were be been has have had ' +
  'it its this that these those after before over under into about amid against says said say will would could ' +
  'new latest live updates update news today india indian his her their they he she we you i not no more than up ' +
  'out what why how who when where all also can may first two three one per cent percent').split(' '));

// Common headline words that don't identify a topic on their own.
const GENERIC = new Set(('government minister ministers court supreme police state states party union report ' +
  'talks record years crore lakh people world global national country countries chief leader leaders ' +
  'centre central public delhi official officials amid calls seeks urges plans scheme issue issues ' +
  'meeting first major announce announced likely second third month week since under').split(' '));

export function tokens(text) {
  return text.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((t) => t.length > 2 && !STOP.has(t))
    .map((t) => (t.length > 4 && t.endsWith('s') && !t.endsWith('ss') ? t.slice(0, -1) : t));
}

function vectorize(items) {
  const docs = items.map((it) => {
    const tf = new Map();
    const add = (t, w) => tf.set(t, (tf.get(t) || 0) + w);
    tokens(it.title).forEach((t) => add(t, 2));
    tokens(it.summary.split(/\s+/).slice(0, 30).join(' ')).forEach((t) => add(t, 1));
    return tf;
  });
  const df = new Map();
  docs.forEach((d) => d.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
  const N = docs.length;
  return docs.map((d) => {
    const v = new Map();
    let norm = 0;
    d.forEach((tf, t) => {
      const w = tf * Math.log(1 + N / df.get(t));
      v.set(t, w);
      norm += w * w;
    });
    norm = Math.sqrt(norm) || 1;
    v.forEach((w, t) => v.set(t, w / norm));
    return v;
  });
}

function cosine(a, b) {
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  let s = 0;
  small.forEach((w, t) => { const o = big.get(t); if (o) s += w * o; });
  return s;
}

/** Group items that report the same event. Union-find over pairwise similarity. */
export function cluster(items, threshold = DEFAULTS.similarity) {
  const vecs = vectorize(items);
  const parent = items.map((_, i) => i);
  const find = (i) => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (cosine(vecs[i], vecs[j]) >= threshold) parent[find(i)] = find(j);
    }
  }
  const groups = new Map();
  items.forEach((it, i) => {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(it);
  });
  return [...groups.values()];
}

// ---------- scoring and selection ----------

function mostCommon(values) {
  const counts = new Map();
  values.forEach((v) => counts.set(v, (counts.get(v) || 0) + 1));
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

export function buildStory(group, now, opts = DEFAULTS) {
  // One vote per outlet, using that outlet's best (highest-weight) item.
  const byOutlet = new Map();
  group.forEach((it) => {
    const prev = byOutlet.get(it.sourceName);
    if (!prev || it.weight > prev.weight) byOutlet.set(it.sourceName, it);
  });
  const outlets = [...byOutlet.values()];
  const coverage = outlets.reduce((s, it) => s + it.weight, 0);

  const newest = Math.max(...group.map((it) => it.publishedAt.getTime()));
  const ageHours = (now - newest) / 36e5;
  const freshness = Math.pow(0.5, ageHours / opts.freshnessHalfLifeHours);

  // Lead item: most trusted source, preferring a real summary and an image.
  const lead = [...group].sort((a, b) =>
    (b.weight - a.weight) || ((b.summary.length > 80) - (a.summary.length > 80)) || (!!b.image - !!a.image))[0];
  // Summary must describe the headline's story: use the lead's own, else the item whose
  // headline overlaps the lead's most (a cluster can hold related but different articles).
  const leadTerms = new Set(tokens(lead.title));
  const overlap = (it) => tokens(it.title).filter((t) => leadTerms.has(t)).length;
  const summarySource = lead.summary.length > 80 ? lead
    : group.filter((it) => it !== lead && it.summary.length > 80 && overlap(it) >= 2)
      .sort((a, b) => overlap(b) - overlap(a) || b.weight - a.weight)[0] || lead;

  // Noisy if the headline we'd show is, or most of the cluster is.
  const noisy = lead.noise || group.filter((it) => it.noise).length > group.length / 2;
  const indianCoverage = outlets.some((it) => !it.foreign);

  return {
    id: canonicalUrl(lead.link).replace(/[^a-z0-9]+/gi, '-').slice(-60),
    title: lead.title,
    summary: truncateWords(summarySource.summary || lead.title, opts.summaryWords),
    category: mostCommon(group.map((it) => it.category)),
    region: mostCommon(group.map((it) => it.region)),
    link: lead.link,
    image: lead.image || group.find((it) => it.image)?.image || null,
    publishedAt: new Date(newest).toISOString(),
    sources: outlets.map((it) => ({ name: it.sourceName, url: it.link })),
    sourceCount: outlets.length,
    noisy,
    // Coverage matters most: log keeps 10 outlets from swamping everything else.
    score: Number((Math.log2(1 + coverage) * (0.55 + 0.45 * freshness)
      * (indianCoverage ? 1 : opts.foreignOnlyFactor)).toFixed(4)),
  };
}

export function selectBalanced(stories, opts = DEFAULTS) {
  const sorted = [...stories].sort((a, b) => b.score - a.score);
  const vecs = new Map(vectorize(sorted.map((s) => ({ title: s.title, summary: s.summary })))
    .map((v, i) => [sorted[i], v]));

  // Trending terms: distinctive words that appear in several of today's headlines (e.g. "delimitation").
  // Two stories sharing one are on the same topic, even if the rest of the wording differs.
  const titleTerms = new Map(sorted.map((s) => [s, new Set(tokens(s.title).filter((t) => t.length >= 5 && !GENERIC.has(t)))]));
  const df = new Map();
  titleTerms.forEach((set) => set.forEach((t) => df.set(t, (df.get(t) || 0) + 1)));
  const topicTerms = new Map([...titleTerms].map(([s, set]) => [s, [...set].filter((t) => df.get(t) >= opts.trendingMinStories)]));
  const sharesTopic = (a, b) =>
    cosine(vecs.get(a), vecs.get(b)) >= opts.topicSimilarity ||
    topicTerms.get(a).some((t) => topicTerms.get(b).includes(t));

  const counts = {};
  const picked = new Set();
  const isLearning = (st) => opts.learningCategories.includes(st.category);
  const tryPick = (st) => {
    if (picked.has(st) || picked.size >= opts.maxStories) return;
    const cap = Math.max(1, Math.floor((opts.categoryCap[st.category] ?? opts.categoryCap.default) * opts.maxStories));
    if ((counts[st.category] || 0) >= cap) return;
    let sameTopic = 0;
    for (const p of picked) if (sharesTopic(p, st)) sameTopic++;
    if (sameTopic >= opts.maxPerTopic) return;
    counts[st.category] = (counts[st.category] || 0) + 1;
    picked.add(st);
  };

  // 1. The best informative stories first, up to their reserved share.
  const learningTarget = Math.round(opts.learningShare * opts.maxStories);
  for (const st of sorted) {
    if (picked.size >= learningTarget) break;
    if (isLearning(st)) tryPick(st);
  }
  // 2. Fill the rest by score, as before.
  for (const st of sorted) tryPick(st);

  return interleave([...picked].sort((a, b) => b.score - a.score), isLearning, opts.learningEvery);
}

/** Highest score first, but never more than `every - 1` cards in a row without a learning story
 *  (while any remain), so they are spread through the feed rather than left at the end. */
export function interleave(stories, isLearning, every) {
  const rest = [...stories];
  const out = [];
  let sinceLearning = 0;
  while (rest.length) {
    let i = 0;
    if (sinceLearning >= every - 1 && !isLearning(rest[0])) {
      const j = rest.findIndex(isLearning);
      if (j >= 0) i = j;
    }
    const [st] = rest.splice(i, 1);
    sinceLearning = isLearning(st) ? 0 : sinceLearning + 1;
    out.push(st);
  }
  return out;
}

/** Full pipeline. Returns the published stories plus counts for the run report. */
export function run(rawItems, { now = Date.now(), ...overrides } = {}) {
  const opts = { ...DEFAULTS, ...overrides };
  const stats = { fetched: rawItems.length };

  const cutoff = now - opts.windowHours * 36e5;
  const seen = new Set();
  const fresh = rawItems.filter((it) => {
    if (!it.publishedAt || it.publishedAt.getTime() < cutoff || it.publishedAt.getTime() > now + 36e5) return false;
    const key = canonicalUrl(it.link);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  stats.last24h = fresh.length;

  fresh.forEach((it) => { it.noise = isNoise(it); it.category = classify(it); });
  stats.noiseItems = fresh.filter((it) => it.noise).length;

  const stories = cluster(fresh, opts.similarity).map((g) => buildStory(g, now, opts));
  stats.clusters = stories.length;

  const kept = stories.filter((s) => !s.noisy || s.sourceCount >= opts.noiseOverrideSources);
  stats.droppedAsNoise = stories.length - kept.length;

  const selected = selectBalanced(kept, opts).map(({ noisy, ...s }) => s);
  stats.published = selected.length;
  stats.byCategory = selected.reduce((m, s) => ({ ...m, [s.category]: (m[s.category] || 0) + 1 }), {});
  return { stories: selected, stats };
}
