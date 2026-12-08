// Data access and small formatting helpers. No React here so it can be unit tested.

export const NEWS_URL =
  import.meta.env?.VITE_NEWS_URL ||
  'https://raw.githubusercontent.com/ApexBharat/shortly/data/data/news.json';

// Resolves to { news, fromCache }. fromCache is true when the service worker
// answered from its cache because the network was down or too slow.
export async function fetchNews(url = NEWS_URL) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`News feed returned HTTP ${res.status}`);
  return { news: normalize(await res.json()), fromCache: res.headers.get('X-Shortly-From-Cache') === '1' };
}

// Defensive: keep only stories with the fields a card needs, so one bad item
// never breaks the whole feed.
export function normalize(data) {
  const stories = (data?.stories || []).filter(
    (s) => s && s.id && s.title && s.link,
  ).map((s) => ({
    ...s,
    title: decodeEntities(s.title),
    summary: decodeEntities(s.summary || ''),
    sources: Array.isArray(s.sources) && s.sources.length
      ? s.sources
      : [{ name: hostName(s.link), url: s.link }],
  }));
  return {
    generatedAt: data?.generatedAt || null,
    windowHours: data?.windowHours || 24,
    categories: data?.categories || {},
    stories,
  };
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function decodeEntities(text) {
  return String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function hostName(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function timeAgo(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  const mins = Math.max(0, Math.round((now - t) / 60000));
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

// Last good feed, so the app opens instantly and still works offline.
const CACHE_KEY = 'shortly:news';

export function loadSavedNews(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(CACHE_KEY);
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function saveNews(news, storage = globalThis.localStorage) {
  try {
    storage?.setItem(CACHE_KEY, JSON.stringify(news));
  } catch {
    /* quota or private mode: the service worker cache still has it */
  }
}

// Keep whichever feed is newer (a slow network reply can be older than what we show).
// On a tie keep the one on screen, so the reader isn't moved.
export function newer(a, b) {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(b.generatedAt || 0) > Date.parse(a.generatedAt || 0) ? b : a;
}

// Liked stories, kept on this device only: { [id]: { title, link, likedAt } }.
const LIKES_KEY = 'shortly:likes';
const MAX_LIKES = 300;

export function loadLikes(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(LIKES_KEY);
    const likes = raw ? JSON.parse(raw) : {};
    return likes && typeof likes === 'object' ? likes : {};
  } catch {
    return {};
  }
}

// Returns a new likes object with the story liked or unliked; keeps the newest MAX_LIKES.
export function toggleLike(likes, story, now = Date.now()) {
  const next = { ...likes };
  if (next[story.id]) {
    delete next[story.id];
    return next;
  }
  next[story.id] = { title: story.title, link: story.link, likedAt: now };
  const ids = Object.keys(next);
  if (ids.length > MAX_LIKES) {
    ids.sort((a, b) => next[a].likedAt - next[b].likedAt)
      .slice(0, ids.length - MAX_LIKES)
      .forEach((id) => delete next[id]);
  }
  return next;
}

export function saveLikes(likes, storage = globalThis.localStorage) {
  try {
    storage?.setItem(LIKES_KEY, JSON.stringify(likes));
  } catch {
    /* quota or private mode: likes last for this visit only */
  }
}
