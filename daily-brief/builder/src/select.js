import { words } from './text.js';

export function canonicalUrl(url) {
  try {
    const u = new URL(url);
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/+$/, '')}`;
  } catch {
    return url;
  }
}

const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'and', 'is', 'at', 'by', 'with', 'as', 'from', 'after', 'over', 'its', 'be', 'are', 'was']);

function titleSet(title) {
  return new Set(words(title).filter((w) => !STOP.has(w)));
}

export function similarity(a, b) {
  const A = titleSet(a);
  const B = titleSet(b);
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both += 1;
  return both / (A.size + B.size - both);
}

// Capitalised words in a headline (names like "Kaani"), lower-cased.
function nameWords(title) {
  return new Set((title.match(/(?<![\p{L}])[\p{Lu}][\p{L}]{3,}/gu) || []).map((w) => w.toLowerCase()).filter((w) => !STOP.has(w)));
}

// Two headlines are about the same story if they are near-identical, or
// share at least two words of which one is a name (Cyclone Kaani ...).
export function sameStory(a, b, threshold = 0.6) {
  if (similarity(a, b) >= threshold) return true;
  const A = titleSet(a);
  const shared = [...titleSet(b)].filter((w) => A.has(w));
  if (shared.length < 2) return false;
  const names = nameWords(a);
  const namesB = nameWords(b);
  return shared.some((w) => names.has(w) && namesB.has(w));
}

// Same link in several feeds, or the same story twice, count once
// (the first one, i.e. the feed order, wins).
export function dedupe(items, threshold = 0.6) {
  const seen = new Set();
  const kept = [];
  for (const item of items) {
    const key = canonicalUrl(item.url);
    if (seen.has(key)) continue;
    if (kept.some((k) => sameStory(k.title, item.title, threshold))) continue;
    seen.add(key);
    kept.push(item);
  }
  return kept;
}

const time = (s) => (s.publishedAt ? Date.parse(s.publishedAt) : 0);

// Balanced top N: each section gets its quota of newest stories, then any
// unused slots go to the newest remaining stories from any section.
export function pickTop(items, feeds, { topStories, maxAgeHours }, now = Date.now()) {
  const fresh = items.filter((s) => !s.publishedAt || now - time(s) <= maxAgeHours * 3600e3);
  const sorted = [...fresh].sort((a, b) => time(b) - time(a));
  const picked = [];
  const used = new Set();
  for (const feed of feeds) {
    const mine = sorted.filter((s) => s.section === feed.section).slice(0, feed.quota);
    for (const s of mine) {
      picked.push(s);
      used.add(s);
    }
  }
  for (const s of sorted) {
    if (picked.length >= topStories) break;
    if (!used.has(s)) {
      picked.push(s);
      used.add(s);
    }
  }
  return picked.slice(0, topStories).sort((a, b) => time(b) - time(a));
}
