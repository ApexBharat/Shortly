import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRss } from '../src/rss.js';
import { dedupe, pickTop, similarity } from '../src/select.js';
import { allowedByRobots, extractText, isPremium, parseRobots } from '../src/article.js';
import { copiedPhrases } from '../src/originality.js';
import { rss, articleHtml } from './helpers.js';

test('parseRss reads title, link, description and date, decoding entities', () => {
  const xml = rss([{ title: 'Rains &amp; floods hit Kerala', url: 'https://www.thehindu.com/news/a.ece', description: '<p>Heavy rain.</p>', date: '2026-12-08T02:00:00Z' }]);
  const [item] = parseRss(xml, 'National');
  assert.equal(item.title, 'Rains & floods hit Kerala');
  assert.equal(item.url, 'https://www.thehindu.com/news/a.ece');
  assert.equal(item.description, 'Heavy rain.');
  assert.equal(item.section, 'National');
  assert.equal(item.publishedAt, '2026-12-08T02:00:00.000Z');
});

test('dedupe drops repeated links and near-identical headlines', () => {
  const items = [
    { title: 'RBI keeps repo rate unchanged at 6.5%', url: 'https://www.thehindu.com/business/x.ece' },
    { title: 'RBI keeps repo rate unchanged at 6.5%', url: 'https://www.thehindu.com/business/x.ece?utm=1' },
    { title: 'RBI keeps the repo rate unchanged at 6.5%', url: 'https://www.thehindu.com/news/y.ece' },
    { title: 'India wins the second Test', url: 'https://www.thehindu.com/sport/z.ece' },
  ];
  assert.equal(dedupe(items).length, 2);
  assert.ok(similarity(items[0].title, items[2].title) > 0.6);
});

test('pickTop fills section quotas, then the newest leftovers, newest first', () => {
  const now = Date.parse('2026-12-08T03:00:00Z');
  const feeds = [{ section: 'A', quota: 1 }, { section: 'B', quota: 1 }];
  const mk = (section, h) => ({ section, title: `${section}${h}`, url: `u${section}${h}`, publishedAt: new Date(now - h * 3600e3).toISOString() });
  const items = [mk('A', 1), mk('A', 2), mk('A', 3), mk('B', 5), mk('A', 30)];
  const top = pickTop(items, feeds, { topStories: 3, maxAgeHours: 24 }, now);
  assert.deepEqual(top.map((s) => s.title), ['A1', 'A2', 'B5']);
});

test('robots rules: disallow, more specific allow, wildcard', () => {
  const rules = parseRobots('User-agent: *\nDisallow: /search\nDisallow: /*?print\nAllow: /search/help\n\nUser-agent: OtherBot\nDisallow: /');
  assert.equal(allowedByRobots(rules, 'https://x.com/news/a.ece'), true);
  assert.equal(allowedByRobots(rules, 'https://x.com/search?q=1'), false);
  assert.equal(allowedByRobots(rules, 'https://x.com/search/help'), true);
  assert.equal(allowedByRobots(rules, 'https://x.com/a.ece?print=1'), false);
  const ours = parseRobots('User-agent: *\nDisallow:\n\nUser-agent: DailyBriefBot\nDisallow: /');
  assert.equal(allowedByRobots(ours, 'https://x.com/news/a.ece'), false);
});

test('premium detection and text extraction', () => {
  assert.equal(isPremium(articleHtml({ premium: true })), true);
  assert.equal(isPremium(articleHtml()), false);
  assert.equal(isPremium('<html></html>', 'https://www.thehindu.com/premium/x.ece'), true);
  const text = extractText(articleHtml({ paras: 3 }));
  assert.equal(text.split('\n\n').length, 3);
  const ld = `<script type="application/ld+json">${JSON.stringify({ '@graph': [{ articleBody: 'Body &amp; more text.' }] })}</script>`;
  assert.equal(extractText(ld), 'Body & more text.');
});

test('copiedPhrases finds 8-word runs and ignores shorter overlaps', () => {
  const src = 'The finance minister said on Monday that the new tax rules will start in April.';
  assert.equal(copiedPhrases('Reports say new tax rules will begin in April next year.', src).length, 0);
  assert.ok(copiedPhrases('She said on Monday that the new tax rules will start soon.', src).length > 0);
});
