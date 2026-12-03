import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Card from './Card.jsx';
import CategoryBar from './CategoryBar.jsx';
import { categoryOptions, fetchNews, timeAgo } from './news.js';

const FILTER_KEY = 'shortly:category';
const readFilter = () => {
  try { return localStorage.getItem(FILTER_KEY) || 'all'; } catch { return 'all'; }
};

export default function App() {
  const [news, setNews] = useState(null);
  const [error, setError] = useState(null);
  const [current, setCurrent] = useState(0);
  const [filter, setFilter] = useState(readFilter);
  const feedRef = useRef(null);

  const load = useCallback(() => {
    setError(null);
    fetchNews().then(setNews, (e) => setError(e.message || 'Could not load news'));
  }, []);

  useEffect(load, [load]);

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
        {news?.generatedAt && (
          <span className="updated">Updated {timeAgo(news.generatedAt)}</span>
        )}
      </header>

      {news && options.length > 2 && (
        <CategoryBar options={options} value={active} onChange={changeFilter} />
      )}

      {!news && !error && <div className="status">Loading the last 24 hours…</div>}

      {error && !news && (
        <div className="status">
          <p>{error}</p>
          <button type="button" className="button" onClick={load}>Try again</button>
        </div>
      )}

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
