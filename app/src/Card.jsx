import { useState } from 'react';
import { timeAgo } from './news.js';

// One story, full-bleed: photo behind, words over a dark fade at the bottom.
// Tapping the card (handled by CardStack) opens the full article.
export default function Card({ story, categoryLabel }) {
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <article className={`ncard cat-${story.category}`}>
      {story.image && !imageFailed && (
        <img
          className="ncard-img"
          src={story.image}
          alt=""
          draggable={false}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
        />
      )}
      <div className="ncard-text">
        <p className="ncard-meta">
          <span className="ncard-dot" aria-hidden="true" />
          {categoryLabel}
          <span aria-hidden="true"> · </span>
          <time dateTime={story.publishedAt}>{timeAgo(story.publishedAt)}</time>
        </p>
        <h2 className="ncard-title">{story.title}</h2>
        {story.summary && <p className="ncard-summary">{story.summary}</p>}
        <p className="ncard-hint">Tap to read the full story</p>
      </div>
    </article>
  );
}
