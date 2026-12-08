import { useCallback, useEffect, useRef, useState } from 'react';
import Card from './Card.jsx';
import CardStack from './CardStack.jsx';
import Snackbar from './Snackbar.jsx';
import { fetchNews, loadLikes, loadSavedNews, newer, saveLikes, saveNews, timeAgo, toggleLike } from './news.js';
import { warmImages } from './pwa.js';
import { shareStory } from './share.js';

// Refetch when the app comes back to the foreground after this long.
const STALE_MS = 15 * 60 * 1000;
// Older than this, tell the reader the news isn't fresh.
const OLD_FEED_MS = 2 * 60 * 60 * 1000;
// Keep the spinner up at least this long so a quick check is still visible.
const MIN_SPIN_MS = 600;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function refreshMessage(result, news) {
  const age = timeAgo(news?.generatedAt);
  switch (result) {
    case 'new': return { text: `Updated · news from ${age}`, tone: 'good' };
    case 'same': return { text: `No newer stories yet · last update ${age}` };
    case 'offline': return { text: "You're offline · showing saved news", tone: 'warn' };
    default: return { text: "Couldn't reach Shortly · try again in a bit", tone: 'warn' };
  }
}

export default function App() {
  const [news, setNews] = useState(loadSavedNews);
  const [error, setError] = useState(null);
  const [index, setIndex] = useState(0);
  const [likes, setLikes] = useState(loadLikes);
  const [refreshing, setRefreshing] = useState(false);
  const [snack, setSnack] = useState(null);
  const newsRef = useRef(news);
  newsRef.current = news;
  const lastFetch = useRef(0);

  const notify = useCallback((msg) => setSnack({ id: Date.now(), ...msg }), []);
  const hideSnack = useCallback(() => setSnack(null), []);

  // Fetch the feed. Resolves to 'new', 'same', 'offline' (answered from the offline cache) or 'error'.
  const load = useCallback(async () => {
    lastFetch.current = Date.now();
    setError(null);
    try {
      const { news: fresh, fromCache } = await fetchNews();
      saveNews(fresh);
      const shown = newsRef.current;
      const next = newer(shown, fresh);
      if (next === shown) return fromCache ? 'offline' : 'same';
      newsRef.current = next;
      setNews(next);
      setIndex(0); // a newer feed starts from its top story
      return fromCache ? 'offline' : 'new';
    } catch (e) {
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
    notify(refreshMessage(result, newsRef.current));
  }, [load, notify, refreshing]);

  // First load: say so if what we can show is offline or old.
  useEffect(() => {
    load().then((result) => {
      const shown = newsRef.current;
      if (!shown) return;
      const age = Date.now() - Date.parse(shown.generatedAt);
      if (result === 'offline' || (result === 'error' && !navigator.onLine)) {
        notify({ text: `You're offline · news from ${timeAgo(shown.generatedAt)}`, tone: 'warn' });
      } else if (age > OLD_FEED_MS) {
        notify({ text: `Showing news from ${timeAgo(shown.generatedAt)}` });
      }
    });
  }, [load, notify]);

  // First visit: refetch once the service worker takes control, so its cache holds the feed.
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw || sw.controller) return;
    const onControl = () => load();
    sw.addEventListener('controllerchange', onControl, { once: true });
    return () => sw.removeEventListener('controllerchange', onControl);
  }, [load]);

  // Back online, or back in the foreground after a while: refresh quietly.
  useEffect(() => {
    const onOnline = () => load();
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastFetch.current > STALE_MS) load();
    };
    window.addEventListener('online', onOnline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('online', onOnline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [load]);

  // Fetch every story image in the background so the feed reads offline.
  useEffect(() => {
    if (news && import.meta.env.PROD) warmImages(news.stories);
  }, [news]);

  const stories = news?.stories || [];
  const count = stories.length ? stories.length + 1 : 0; // + the "all caught up" card
  const current = index < stories.length ? stories[index] : null;
  const liked = Boolean(current && likes[current.id]);

  const like = () => {
    if (!current) return;
    const next = toggleLike(likes, current);
    setLikes(next);
    saveLikes(next);
  };

  const share = async () => {
    if (!current) return;
    const result = await shareStory(current);
    if (result === 'copied') notify({ text: 'Link copied', tone: 'good' });
    if (result === 'failed') notify({ text: "Couldn't share this story", tone: 'warn' });
  };

  const openStory = useCallback((i) => {
    const s = newsRef.current?.stories[i];
    if (s) window.open(s.link, '_blank', 'noopener,noreferrer');
  }, []);

  const renderCard = useCallback((i) => {
    if (i < stories.length) {
      const s = stories[i];
      return <Card story={s} categoryLabel={news.categories[s.category] || s.category} />;
    }
    return (
      <section className="ncard end-card">
        <p className="end-title">You're all caught up</p>
        <p className="end-sub">
          {stories.length} stories worth knowing from the last {news.windowHours} hours.
          {news.generatedAt && ` Updated ${timeAgo(news.generatedAt)}.`}
        </p>
        <div className="end-actions">
          <button type="button" className="pill" onClick={() => setIndex(0)}>Start again</button>
          <RefreshButton busy={refreshing} onClick={refresh} label="Check for new stories" />
        </div>
      </section>
    );
  }, [news, refresh, refreshing, stories]);

  const keyFor = useCallback((i) => (i < stories.length ? stories[i].id : 'end'), [stories]);

  return (
    <div className="app">
      <h1 className="visually-hidden">Shortly</h1>

      {news && (
        <CardStack
          count={count}
          index={Math.min(index, count - 1)}
          onIndexChange={setIndex}
          renderCard={renderCard}
          keyFor={keyFor}
          onTap={openStory}
          label="News stories"
        />
      )}

      {!news && (
        <div className="stage">
          <div className="ncard placeholder">
            {error ? (
              <>
                <p className="end-title">Couldn't load the news</p>
                <p className="end-sub">{error}</p>
                <RefreshButton busy={refreshing} onClick={refresh} label="Try again" />
              </>
            ) : (
              <p className="end-sub">Loading the last 24 hours…</p>
            )}
          </div>
        </div>
      )}

      <div className={`actions${current ? '' : ' hidden'}`}>
        <button
          type="button"
          className={`action like${liked ? ' on' : ''}`}
          aria-pressed={liked}
          aria-label={liked ? 'Unlike' : 'Like'}
          onClick={like}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
        <button type="button" className="action share" aria-label="Share" onClick={share}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13" />
          </svg>
        </button>
      </div>

      <Snackbar message={snack} onDone={hideSnack} />
    </div>
  );
}

function RefreshButton({ busy, onClick, label }) {
  return (
    <button type="button" className="pill refresh-btn" onClick={onClick} disabled={busy} aria-busy={busy}>
      {busy && <span className="spinner" aria-hidden="true" />}
      {busy ? 'Checking…' : label}
    </button>
  );
}
