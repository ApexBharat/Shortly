import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeEntities, normalize, sourceLine, timeAgo } from '../src/news.js';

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

test('sourceLine', () => {
  const s = (...n) => n.map((name) => ({ name }));
  assert.equal(sourceLine(s('A')), 'A');
  assert.equal(sourceLine(s('A', 'B')), 'A and B');
  assert.equal(sourceLine(s('A', 'B', 'C')), 'A, B and C');
  assert.equal(sourceLine(s('A', 'B', 'C', 'D', 'E')), 'A, B and 3 more');
});

test('categoryOptions lists only categories with stories, in feed order', async () => {
  const { categoryOptions } = await import('../src/news.js');
  const opts = categoryOptions({
    categories: { politics: 'Politics', economy: 'Economy', world: 'World' },
    stories: [{ category: 'world' }, { category: 'politics' }, { category: 'world' }, { category: 'mystery' }],
  });
  assert.deepEqual(opts.map((o) => [o.key, o.count]), [['all', 4], ['politics', 1], ['world', 2], ['mystery', 1]]);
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
