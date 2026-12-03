import { useState } from 'react';
import { sourceLine, timeAgo } from './news.js';

export default function Card({ story, categoryLabel, index, total, eager }) {
  const [imageFailed, setImageFailed] = useState(false);
  const [showSources, setShowSources] = useState(false);
  const count = story.sourceCount || story.sources.length;
  const hasImage = story.image && !imageFailed;

  return (
    <article className="card" aria-label={`Story ${index + 1} of ${total}`} data-index={index}>
      <div className={`card-media cat-${story.category}`}>
        {hasImage && (
          <img
            src={story.image}
            alt=""
            loading={eager ? 'eager' : 'lazy'}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
          />
        )}
        <span className={`chip cat-${story.category}`}>{categoryLabel}</span>
      </div>

      <div className="card-body">
        <h2 className="headline">{story.title}</h2>
        <p className="summary">{story.summary}</p>
        <p className="meta">
          <time dateTime={story.publishedAt}>{timeAgo(story.publishedAt)}</time>
          <span aria-hidden="true"> · </span>
          {index + 1} / {total}
        </p>
      </div>

      <footer className="card-foot">
        <button
          type="button"
          className="coverage"
          aria-expanded={showSources}
          onClick={() => setShowSources((v) => !v)}
        >
          <strong>Covered by {count} {count === 1 ? 'outlet' : 'outlets'}</strong>
          <span className="coverage-names">{sourceLine(story.sources)}</span>
        </button>
        <a className="read-more" href={story.link} target="_blank" rel="noopener noreferrer">
          Read full story <span aria-hidden="true">→</span>
        </a>

        {showSources && (
          <ul className="source-list">
            {story.sources.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer">{s.name}</a>
              </li>
            ))}
          </ul>
        )}
      </footer>
    </article>
  );
}
