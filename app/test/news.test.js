import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, normalize, timeAgo } from '../src/news.js';

test('decodeEntities handles named and numeric entities', () => {
  assert.equal(decodeEntities('A &amp; B &#8217;s &#x2014; &nbsp;x &bogus;'), 'A & B ’s —  x &bogus;'.replace(' ', ' '));
});

test('normalize drops broken stories and fills missing sources', () => {
  const out = normalize({
    stories: [
      { id: 'a', title: 'T &amp; U', link: 'https://www.example.com/x', summary: 'S' },
      { id: 'b', title: 'no link' },
      null,
    ],
  });
  assert.equal(out.stories.length, 1);
  assert.equal(out.stories[0].title, 'T & U');
  assert.deepEqual(out.stories[0].sources, [{ name: 'example.com', url: 'https://www.example.com/x' }]);
  assert.equal(out.windowHours, 24);
});

test('timeAgo', () => {
  const now = Date.parse('2026-12-03T10:00:00Z');
  assert.equal(timeAgo('2026-12-03T09:59:50Z', now), 'just now');
  assert.equal(timeAgo('2026-12-03T09:35:00Z', now), '25 min ago');
  assert.equal(timeAgo('2026-12-03T05:00:00Z', now), '5h ago');
  assert.equal(timeAgo('nope', now), '');
});

test('newer keeps the shown feed on a tie and takes a strictly newer one', async () => {
  const { newer } = await import('../src/news.js');
  const a = { generatedAt: '2026-12-03T08:00:00Z' };
  const same = { generatedAt: '2026-12-03T08:00:00Z' };
  const later = { generatedAt: '2026-12-03T09:00:00Z' };
  assert.equal(newer(a, same), a);
  assert.equal(newer(a, later), later);
  assert.equal(newer(later, a), later);
  assert.equal(newer(null, a), a);
});

test('saved news round-trips through storage and survives bad JSON', async () => {
  const { loadSavedNews, saveNews } = await import('../src/news.js');
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  assert.equal(loadSavedNews(storage), null);
  saveNews({ generatedAt: 'x', categories: {}, stories: [{ id: '1', title: 't', link: 'https://a.b/c' }] }, storage);
  assert.equal(loadSavedNews(storage).stories.length, 1);
  mem.set('shortly:news', '{broken');
  assert.equal(loadSavedNews(storage), null);
});

test('likes toggle on and off and keep only the newest 300', async () => {
  const { toggleLike, loadLikes, saveLikes } = await import('../src/news.js');
  const story = (id) => ({ id, title: `T${id}`, link: `https://x/${id}` });
  let likes = toggleLike({}, story('a'), 1);
  assert.deepEqual(Object.keys(likes), ['a']);
  likes = toggleLike(likes, story('a'), 2);
  assert.deepEqual(likes, {});
  for (let i = 0; i < 305; i++) likes = toggleLike(likes, story(`s${i}`), i);
  assert.equal(Object.keys(likes).length, 300);
  assert.ok(!likes.s0 && likes.s304, 'oldest dropped first');
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  saveLikes({ a: { title: 'T', link: 'L', likedAt: 1 } }, storage);
  assert.ok(loadLikes(storage).a);
  mem.set('shortly:likes', 'not json');
  assert.deepEqual(loadLikes(storage), {});
});

test('share uses the share sheet, falls back to copying, and treats cancel as cancel', async () => {
  const { shareStory } = await import('../src/share.js');
  const story = { title: 'RBI hikes rates', link: 'https://x/rbi' };
  let shared;
  assert.equal(await shareStory(story, { share: async (d) => { shared = d; } }), 'shared');
  assert.equal(shared.url, 'https://x/rbi');
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  assert.equal(await shareStory(story, { share: async () => { throw abort; } }), 'cancelled');
  let copied;
  assert.equal(await shareStory(story, { clipboard: { writeText: async (t) => { copied = t; } } }), 'copied');
  assert.match(copied, /https:\/\/x\/rbi/);
  assert.equal(await shareStory(story, {}), 'failed');
});

test('stack geometry: drag hand-over lines up exactly', async () => {
  const { cardTransform, dragOutcome, GAP } = await import('../src/stack.js');
  const w = 320;
  // Cards behind peek out to the right and shrink.
  const c1 = cardTransform(1, 0, w);
  const c2 = cardTransform(2, 0, w);
  assert.ok(c1.x > 0 && c2.x > c1.x && c1.scale < 1 && c2.scale < c1.scale);
  // Fully dragged to next: card 1 sits exactly where card 0 sits at rest.
  assert.deepEqual(
    { x: cardTransform(1, -w, w).x, s: cardTransform(1, -w, w).scale },
    { x: cardTransform(0, 0, w).x, s: cardTransform(0, 0, w).scale },
  );
  // ...and the current card ends exactly where the "previous" slot waits.
  assert.equal(cardTransform(0, -(w + GAP), w).x, cardTransform(-1, 0, w).x);
  // Fully dragged back: the previous card lands at rest, the current one becomes card 1.
  assert.equal(cardTransform(-1, w + GAP, w).x, 0);
  assert.equal(cardTransform(0, w + GAP, w).x, cardTransform(1, 0, w).x);
  // Swipe decisions
  const both = { canPrev: true, canNext: true };
  assert.equal(dragOutcome(-100, 400, w, both), 1);
  assert.equal(dragOutcome(30, 400, w, both), 0);
  assert.equal(dragOutcome(40, 60, w, both), -1, 'quick flick');
  assert.equal(dragOutcome(-200, 400, w, { canPrev: true, canNext: false }), 0, 'no next card');
});
