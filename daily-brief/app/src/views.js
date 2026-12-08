import { h, icon, ICONS } from './dom.js';
import { dateLabel, highlight, paragraphs, readingMinutes, sectionGradient, sectionsOf, updatedLabel } from './format.js';

// A drawn cover: the section's colours and the story's emoji.
export function media(story) {
  return h(
    'div',
    { class: 'media', style: { background: sectionGradient(story.section) }, 'aria-hidden': 'true' },
    h('span', { class: 'media-emoji' }, story.emoji || '📰'),
  );
}

function meta(story) {
  return h('p', { class: 'meta' }, h('span', { class: 'meta-section' }, story.section), ' · ', `${readingMinutes(story)} min read`);
}

function card(story, hero) {
  return h(
    'a',
    { class: hero ? 'card hero' : 'card', href: `#/story/${encodeURIComponent(story.id)}` },
    media(story),
    h('div', { class: 'card-text' }, meta(story), h('h2', { class: 'card-title' }, h('span', { class: 'emoji', 'aria-hidden': 'true' }, story.emoji, ' '), story.title)),
  );
}

export function themeButton(onToggle) {
  const dark = document.documentElement.dataset.theme === 'dark' || (!document.documentElement.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  return h('button', { class: 'icon-btn', type: 'button', 'aria-label': dark ? 'Switch to light mode' : 'Switch to dark mode', onclick: onToggle }, icon(dark ? ICONS.sun : ICONS.moon));
}

export function homeView({ edition, status, filter, onFilter, onTheme }) {
  const root = h('div', { class: 'home' });
  const when = edition?.updatedAt || edition?.generatedAt;
  const note = status === 'saved' || !navigator.onLine ? 'Offline · showing the saved edition' : edition?.sample ? 'Sample edition for local development' : '';
  root.append(
    h(
      'header',
      { class: 'masthead' },
      h('div', { class: 'masthead-row' }, h('h1', { class: 'brand' }, 'Daily Brief'), themeButton(onTheme)),
      edition && h('p', { class: 'dateline' }, dateLabel(when), h('span', { class: 'dot' }, ' · '), updatedLabel(when)),
      note && h('p', { class: 'status' }, note),
    ),
  );
  if (!edition && status === 'loading') return root;
  if (!edition) {
    root.append(
      h(
        'div',
        { class: 'empty' },
        h('p', { class: 'empty-emoji', 'aria-hidden': 'true' }, status === 'empty' ? '🗞️' : '📡'),
        h('h2', {}, status === 'empty' ? 'The first edition is on its way' : "Couldn't load today's brief"),
        h('p', {}, status === 'empty' ? 'New editions arrive at 12:00 AM, 8:00 AM and 4:00 PM IST.' : 'Check your connection and try again.'),
        h('button', { class: 'pill', type: 'button', onclick: () => location.reload() }, 'Try again'),
      ),
    );
    return root;
  }
  const sections = sectionsOf(edition);
  const chips = h('nav', { class: 'chips', 'aria-label': 'Sections' });
  for (const s of ['All', ...sections]) {
    const active = (filter || 'All') === s;
    chips.append(h('button', { class: 'chip', type: 'button', 'aria-pressed': String(active), onclick: () => onFilter(s === 'All' ? null : s) }, s));
  }
  root.append(chips);
  const stories = edition.stories.filter((s) => !filter || s.section === filter);
  root.append(h('main', { class: 'list' }, stories.map((s, i) => card(s, i === 0))));
  root.append(h('footer', { class: 'foot' }, 'Summaries are written by an open-source AI model from The Hindu’s reporting. Tap a story to read it; each links to the original.'));
  return root;
}

export function readerView(story) {
  const article = h('article', { class: 'reader' });
  const cover = h('figure', { class: 'cover' }, media(story));
  article.append(cover);

  const col = h('div', { class: 'column' });
  col.append(h('p', { class: 'meta' }, h('span', { 'aria-hidden': 'true' }, `${story.emoji} `), h('span', { class: 'meta-section' }, story.section), ' · ', `${readingMinutes(story)} min read`));
  col.append(h('h1', { class: 'title' }, story.title));

  const vocab = story.vocabulary || [];
  const seen = new Set();
  const body = h('div', { class: 'body' });
  for (const p of paragraphs(story.summary)) {
    body.append(
      h(
        'p',
        {},
        highlight(p, vocab, seen).map((seg) =>
          seg.vocab === undefined ? seg.text : h('button', { class: 'vword', type: 'button', 'data-vocab': seg.vocab, 'aria-expanded': 'false' }, seg.text),
        ),
      ),
    );
  }
  col.append(body);

  col.append(h('aside', { class: 'backstory' }, h('h2', {}, 'Backstory'), paragraphs(story.backstory).map((p) => h('p', {}, p))));
  col.append(h('section', { class: 'why' }, h('h2', {}, 'Why it matters'), h('p', {}, story.why_it_matters)));

  if (vocab.length) {
    col.append(
      h(
        'section',
        { class: 'words' },
        h('h2', {}, 'Words to know'),
        h('div', { class: 'word-cards' }, vocab.map((v) => h('div', { class: 'word-card' }, h('p', { class: 'word' }, v.word), h('p', { class: 'meaning' }, v.meaning), h('p', { class: 'example' }, `“${v.example}”`)))),
      ),
    );
  }

  col.append(h('a', { class: 'readmore', href: story.url, target: '_blank', rel: 'noopener' }, 'Read full article on The Hindu ', icon(ICONS.arrow)));
  col.append(
    h('p', { class: 'note' }, story.premium ? 'Written by an open-source AI model from the story’s public description; the full report is for The Hindu’s subscribers.' : 'Written by an open-source AI model from The Hindu’s report. AI can make mistakes: read the original for full details.'),
  );
  article.append(col);

  // Tap a highlighted word to see its meaning just below it.
  const gloss = h('div', { class: 'gloss', role: 'status', hidden: true });
  col.append(gloss);
  let open = null;
  const close = () => {
    gloss.hidden = true;
    open?.setAttribute('aria-expanded', 'false');
    open = null;
  };
  col.addEventListener('click', (e) => {
    const btn = e.target.closest('.vword');
    if (!btn) return close();
    if (open === btn) return close();
    close();
    const v = vocab[Number(btn.dataset.vocab)];
    gloss.replaceChildren(h('strong', {}, v.word), ' ', v.meaning);
    gloss.hidden = false;
    const c = col.getBoundingClientRect();
    const b = btn.getBoundingClientRect();
    const width = Math.min(320, c.width - 16);
    gloss.style.width = `${width}px`;
    gloss.style.left = `${Math.max(8, Math.min(b.left - c.left + b.width / 2 - width / 2, c.width - width - 8))}px`;
    gloss.style.top = `${b.bottom - c.top + 8}px`;
    btn.setAttribute('aria-expanded', 'true');
    open = btn;
  });
  article.closeGloss = close;
  return article;
}
