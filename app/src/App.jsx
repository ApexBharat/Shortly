import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Card from './Card.jsx';
import CategoryBar from './CategoryBar.jsx';
import Snackbar from './Snackbar.jsx';
import { categoryOptions, fetchNews, loadSavedNews, newer, saveNews, timeAgo } from './news.js';
import { warmImages } from './pwa.js';
import useInstall from './useInstall.js';

const FILTER_KEY = 'shortly:category';
const readFilter = () => {
  try { return localStorage.getItem(FILTER_KEY) || 'all'; } catch { return 'all'; }
};

// Refetch when the app comes back to the foreground after this long.
const STALE_MS = 15 * 60 * 1000;
// The feed is rebuilt hourly; older than this means we're not seeing fresh news.
const OLD_FEED_MS = 2 * 60 * 60 * 1000;
// Keep the spinner up at least this long so a quick check is still visible.
const MIN_SPIN_MS = 600;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// What a manual refresh found, as a snackbar message.
function refreshMessage(result, news) {
  const age = timeAgo(news?.generatedAt);
  switch (result) {
    case 'new':
      return { text: `Updated · news from ${age}`, tone: 'good' };
    case 'same':
      return { text: `No newer news yet · last update ${age}` };
    case 'offline':
      return { text: "You're offline · showing saved news", tone: 'warn' };
    default:
      return { text: "Couldn't reach Shortly · try again in a bit", tone: 'warn' };
  }
}

export default function App() {
  const [news, setNews] = useState(loadSavedNews);
  const [error, setError] = useState(null);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [current, setCurrent] = useState(0);
  const [filter, setFilter] = useState(readFilter);
  const feedRef = useRef(null);
  const lastFetch = useRef(0);
  const { canInstall, install, iosHint } = useInstall();
  const [showIosHint, setShowIosHint] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [snack, setSnack] = useState(null);
  const newsRef = useRef(news);
  newsRef.current = news;

  // Fetch the feed. Resolves to what happened: 'new' (a newer feed is now shown),
  // 'same' (nothing newer), 'offline' (answered from the offline cache) or 'error'.
  const load = useCallback(async () => {
    lastFetch.current = Date.now();
    setError(null);
    try {
      const { news: fresh, fromCache } = await fetchNews();
      setOffline(fromCache);
      saveNews(fresh);
      const shown = newsRef.current;
      const next = newer(shown, fresh);
      if (next === shown) return fromCache ? 'offline' : 'same';
      // A newer feed replaces what's on screen: start from its top story.
      if (shown && feedRef.current) {
        feedRef.current.scrollTop = 0;
        setCurrent(0);
      }
      newsRef.current = next;
      setNews(next);
      return fromCache ? 'offline' : 'new';
    } catch (e) {
      setOffline(true);
      setError(e.message || 'Could not load news');
      return 'error';
    }
  }, []);

  // A refresh the reader asked for: spinner on the button, result in a snackbar.
  const refresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    const [result] = await Promise.all([load(), wait(MIN_SPIN_MS)]);
    setRefreshing(false);
    setSnack({ id: Date.now(), ...refreshMessage(result, newsRef.current) });
  }, [load, refreshing]);

  const hideSnack = useCallback(() => setSnack(null), []);

  useEffect(() => {
    load();
  }, [load]);

  // First visit: refetch once the service worker takes control, so its cache
  // also holds the feed for offline use.
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw || sw.controller) return;
    const onControl = () => load();
    sw.addEventListener('controllerchange', onControl, { once: true });
    return () => sw.removeEventListener('controllerchange', onControl);
  }, [load]);

  // Back online, or back in the foreground after a while: refresh.
  useEffect(() => {
    const onOnline = () => load();
    const onOffline = () => setOffline(true);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch.current > STALE_MS) load();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  // Fetch every story image in the background so the feed reads offline.
  useEffect(() => {
    if (news && import.meta.env.PROD) warmImages(news.stories);
  }, [news]);

  const feedAge = news?.generatedAt ? Date.now() - Date.parse(news.generatedAt) : 0;

  const options = useMemo(() => (news ? categoryOptions(news) : []), [news]);
  // A remembered category with no stories today falls back to All.
  const active = options.some((o) => o.key === filter) ? filter : 'all';
  const stories = useMemo(() => {
    const all = news?.stories || [];
    return active === 'all' ? all : all.filter((s) => s.category === active);
  }, [news, active]);

  const changeFilter = useCallback((key) => {
    setFilter(key);
    try { localStorage.setItem(FILTER_KEY, key); } catch { /* private mode */ }
    if (feedRef.current) feedRef.current.scrollTop = 0;
    setCurrent(0);
  }, []);

  // Track which card is snapped into view.
  const onScroll = useCallback(() => {
    const el = feedRef.current;
    if (el) setCurrent(Math.round(el.scrollTop / el.clientHeight));
  }, []);

  const goTo = useCallback((i) => {
    const el = feedRef.current;
    if (!el) return;
    el.scrollTo({ top: i * el.clientHeight, behavior: 'smooth' });
  }, []);

  // Keyboard: arrows, j/k, page keys, space.
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      const next = ['ArrowDown', 'j', 'PageDown', ' '].includes(e.key);
      const prev = ['ArrowUp', 'k', 'PageUp'].includes(e.key);
      if (!next && !prev) return;
      e.preventDefault();
      goTo(Math.max(0, Math.min(stories.length, current + (next ? 1 : -1))));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [current, goTo, stories.length]);

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand">Shortly</h1>
        <div className="topbar-right">
          {news?.generatedAt && (
            <span className="updated">Updated {timeAgo(news.generatedAt)}</span>
          )}
          {canInstall && (
            <button
              type="button"
              className="install"
              onClick={iosHint ? () => setShowIosHint((v) => !v) : install}
            >
              Install
            </button>
          )}
        </div>
      </header>

      {showIosHint && (
        <div className="notice" role="status">
          To install, tap <strong>Share</strong> then <strong>Add to Home Screen</strong>.
          <button type="button" className="notice-close" aria-label="Close" onClick={() => setShowIosHint(false)}>×</button>
        </div>
      )}

      {news && (offline || feedAge > OLD_FEED_MS) && (
        <div className="notice offline" role="status">
          {offline ? 'Offline · showing' : 'Showing'} news from {timeAgo(news.generatedAt) || 'earlier'}
          <RefreshButton busy={refreshing} onClick={refresh} className="notice-action" label="Retry" />
        </div>
      )}

      {news && options.length > 2 && (
        <CategoryBar options={options} value={active} onChange={changeFilter} />
      )}

      {!news && !error && <div className="status">Loading the last 24 hours…</div>}

      {error && !news && (
        <div className="status">
          <p>{error}</p>
          <RefreshButton busy={refreshing} onClick={refresh} className="button" label="Try again" />
        </div>
      )}

      <Snackbar message={snack} onDone={hideSnack} />

      {news && (
        <main className="feed" ref={feedRef} onScroll={onScroll}>
          {stories.map((story, i) => (
            <Card
              key={story.id}
              story={story}
              categoryLabel={news.categories[story.category] || story.category}
              index={i}
              total={stories.length}
              eager={Math.abs(i - current) <= 1}
            />
          ))}
          <section className="card end-card">
            <p className="end-title">You're all caught up</p>
            <p className="end-sub">
              {stories.length} {active === 'all' ? '' : `${news.categories[active] || active} `}
              {stories.length === 1 ? 'story' : 'stories'} from the last {news.windowHours} hours.
              {news.generatedAt && ` Updated ${timeAgo(news.generatedAt)}.`}
            </p>
            <div className="end-actions">
              <button type="button" className="button" onClick={() => goTo(0)}>Back to top</button>
              {active !== 'all' && (
                <button type="button" className="button" onClick={() => changeFilter('all')}>
                  See all stories
                </button>
              )}
            </div>
          </section>
        </main>
      )}
    </div>
  );
}

function RefreshButton({ busy, onClick, className, label }) {
  return (
    <button
      type="button"
      className={`${className} refresh-btn`}
      onClick={onClick}
      disabled={busy}
      aria-busy={busy}
    >
      {busy && <span className="spinner" aria-hidden="true" />}
      {busy ? 'Checking…' : label}
    </button>
  );
}
