import { useCallback, useEffect, useRef, useState } from 'react';
import Card from './Card.jsx';
import { fetchNews, timeAgo } from './news.js';

export default function App() {
  const [news, setNews] = useState(null);
  const [error, setError] = useState(null);
  const [current, setCurrent] = useState(0);
  const feedRef = useRef(null);

  const load = useCallback(() => {
    setError(null);
    fetchNews().then(setNews, (e) => setError(e.message || 'Could not load news'));
  }, []);

  useEffect(load, [load]);

  const stories = news?.stories || [];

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
              {stories.length} stories from the last {news.windowHours} hours.
              {news.generatedAt && ` Updated ${timeAgo(news.generatedAt)}.`}
            </p>
            <button type="button" className="button" onClick={() => goTo(0)}>Back to top</button>
          </section>
        </main>
      )}
    </div>
  );
}
