import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed } from '../src/feeds.js';
import { isNoise, classify, cluster, run, truncateWords, canonicalUrl, interleave } from '../src/pipeline.js';

const NOW = Date.parse('2026-12-03T08:00:00Z');
const hoursAgo = (h) => new Date(NOW - h * 36e5);
const item = (o) => ({
  sourceId: o.src, sourceName: o.src, region: o.region || 'india', foreign: !!o.foreign, weight: o.weight ?? 1,
  categoryHint: o.hint || null, title: o.title, summary: o.summary || '', link: o.link || `https://${o.src}.com/${encodeURIComponent(o.title)}`,
  image: null, feedCategories: [], publishedAt: o.at ?? hoursAgo(2),
});

test('parses RSS 2.0, Atom and RDF feeds', () => {
  const src = { id: 's', name: 'S', region: 'india', weight: 1 };
  const rss = `<rss><channel><item><title>RBI holds repo rate</title><link>https://x.com/a?utm_source=rss</link>
    <description><![CDATA[<p>The <b>RBI</b> kept rates steady.</p><img src="https://x.com/i.jpg">]]></description>
    <pubDate>Thu, 03 Dec 2026 06:00:00 GMT</pubDate></item></channel></rss>`;
  const [a] = parseFeed(rss, src);
  assert.equal(a.title, 'RBI holds repo rate');
  assert.equal(a.summary, 'The RBI kept rates steady.');
  assert.equal(a.image, 'https://x.com/i.jpg');
  assert.equal(a.publishedAt.toISOString(), '2026-12-03T06:00:00.000Z');

  const atom = `<feed><entry><title>ISRO launch</title><link rel="alternate" href="https://y.com/b"/>
    <updated>2026-12-03T05:00:00Z</updated><summary>Rocket lifts off</summary></entry></feed>`;
  assert.equal(parseFeed(atom, src)[0].link, 'https://y.com/b');

  const rdf = `<rdf:RDF><item><title>EU summit</title><link>https://z.com/c</link><dc:date>2026-12-03T04:00:00Z</dc:date></item></rdf:RDF>`;
  assert.equal(parseFeed(rdf, src)[0].title, 'EU summit');
});

test('flags crime, accidents and gossip as noise but not policy news', () => {
  assert.ok(isNoise(item({ src: 'a', title: 'Man murdered over property dispute in Meerut' })));
  assert.ok(isNoise(item({ src: 'a', title: 'Five dead as bus overturned; road accident on highway' })));
  assert.ok(isNoise(item({ src: 'a', title: 'Actress stuns in red carpet outfit' })));
  assert.ok(isNoise(item({ src: 'a', title: 'Budget update', link: 'https://a.com/entertainment/x' })));
  assert.ok(!isNoise(item({ src: 'a', title: 'Parliament passes Data Protection Amendment Bill' })));
  assert.ok(!isNoise(item({ src: 'a', title: 'Sensex rallies 800 points as inflation cools' })));
});

test('classifies by keywords, with case-sensitive acronyms', () => {
  assert.equal(classify(item({ src: 'a', title: 'RBI cuts repo rate as inflation eases' })), 'economy');
  assert.equal(classify(item({ src: 'a', title: 'ISRO launches satellite for AI-based weather research' })), 'science-tech');
  assert.equal(classify(item({ src: 'a', title: 'BJP and Congress trade barbs ahead of polls' })), 'politics');
  // "us" the pronoun must not make this a world story
  assert.notEqual(classify(item({ src: 'a', title: 'Let us talk about monsoon rainfall and climate', hint: null })), 'world');
});

test('clusters the same event from different outlets', () => {
  const items = [
    item({ src: 'hindu', title: 'RBI keeps repo rate unchanged at 6.5%, cuts GDP forecast' }),
    item({ src: 'ie', title: 'RBI leaves repo rate unchanged at 6.5 per cent; lowers GDP growth forecast' }),
    item({ src: 'mint', title: 'RBI policy: repo rate unchanged at 6.5%, GDP forecast cut' }),
    item({ src: 'bbc', title: 'Chandrayaan-4 mission gets cabinet approval' }),
  ];
  const groups = cluster(items).map((g) => g.length).sort();
  assert.deepEqual(groups, [1, 3]);
});

test('ranks widely covered stories first, drops old and noisy ones, keeps category balance', () => {
  const items = [
    // widely covered economy story
    ...['hindu', 'ie', 'mint', 'ht'].map((s) => item({ src: s, title: 'RBI keeps repo rate unchanged, cuts GDP growth forecast' })),
    // single-source science story
    item({ src: 'bbc', title: 'ISRO satellite launch tracks monsoon research data' }),
    // noisy story, two sources
    ...['toi', 'ht'].map((s) => item({ src: s, title: 'Man murdered in property dispute, police say' })),
    // older than 24h
    item({ src: 'hindu', title: 'Old cabinet decision on scheme', at: hoursAgo(30) }),
    // many political stories to test the cap
    ...Array.from({ length: 12 }, (_, i) => item({ src: `p${i}`, title: `BJP Congress opposition rally election campaign number${i} district${i}` })),
  ];
  const { stories, stats } = run(items, { now: NOW, maxStories: 10 });
  assert.equal(stories[0].category, 'economy');
  assert.equal(stories[0].sourceCount, 4);
  assert.ok(!stories.some((s) => /murdered/.test(s.title)));
  assert.ok(!stories.some((s) => /Old cabinet/.test(s.title)));
  assert.ok(stories.filter((s) => s.category === 'politics').length <= 2, 'politics capped at 20%');
  assert.equal(stats.last24h, items.length - 1);
});

test('a very widely covered noisy story still gets through', () => {
  const items = ['a', 'b', 'c', 'd', 'e', 'f'].map((s) =>
    item({ src: s, title: 'Train accident in Odisha: rail safety probe ordered by railway ministry' }));
  const { stories } = run(items, { now: NOW });
  assert.equal(stories.length, 1);
});

test('helpers', () => {
  assert.equal(canonicalUrl('https://www.x.com/a/?utm_source=rss#top'), 'x.com/a');
  assert.equal(truncateWords('one two three four', 2), 'one two…');
});

test('keeps at most two stories on the same topic', () => {
  const items = [
    ...['a', 'b', 'c'].map((s) => item({ src: s, title: 'Delimitation Bill passed in Rajya Sabha after long debate' })),
    ...['d', 'e'].map((s) => item({ src: s, title: 'Opposition walks out over Delimitation Bill vote in Rajya Sabha' })),
    ...['f', 'g'].map((s) => item({ src: s, title: 'Delimitation Bill: MPs cross-vote in Rajya Sabha, party seeks details' })),
    item({ src: 'h', title: 'RBI keeps repo rate unchanged amid inflation worries' }),
  ];
  const { stories } = run(items, { now: NOW, similarity: 0.9 }); // force separate clusters
  assert.equal(stories.filter((s) => /Delimitation/.test(s.title)).length, 2);
  assert.ok(stories.some((s) => /RBI/.test(s.title)));
});

test('a world story no Indian outlet covered ranks below one that Indian outlets covered', () => {
  const items = [
    ...['The Guardian', 'Al Jazeera'].map((s) => item({ src: s, region: 'world', foreign: true, title: 'Paraguay charges former first lady with laundering cash' })),
    item({ src: 'The Hindu', region: 'world', title: 'India and EU hold trade talks on tariffs in Brussels' }),
    item({ src: 'BBC', region: 'world', foreign: true, title: 'India and EU hold trade talks on tariffs in Brussels' }),
  ];
  const { stories } = run(items, { now: NOW });
  assert.match(stories[0].title, /India and EU/);
});

test('catches spurious liquor deaths as noise', () => {
  assert.ok(isNoise(item({ src: 'a', title: 'Seven people die after allegedly consuming spurious liquor in Odisha' })));
  assert.ok(isNoise(item({ src: 'a', title: 'Kochi City DANSAF seizes 118 suspected LSD stamps, arrests two' })));
});

test('treats stories sharing a trending headline word as one topic', () => {
  const items = [
    item({ src: 'a', title: 'Delimitation Bill: how the numbers stack up in the Upper House' }),
    item({ src: 'b', title: 'RJD chief fumes over cross-voting on delimitation' }),
    item({ src: 'c', title: 'Court declines to restrain former MPs from voting on delimitation' }),
    item({ src: 'd', title: 'How the Lok Sabha voted on delimitation in December' }),
    item({ src: 'e', title: 'ISRO readies Gaganyaan crew module for uncrewed test flight' }),
  ];
  const { stories } = run(items, { now: NOW });
  assert.equal(stories.filter((s) => /delimitation/i.test(s.title)).length, 2);
  assert.ok(stories.some((s) => /ISRO/.test(s.title)));
});

test('reserves part of the list for informative stories, spread through the feed', () => {
  const outlets = ['a', 'b', 'c', 'd', 'e'];
  const big = (title) => outlets.map((src) => item({ src, title }));
  const items = [
    // widely covered, distinct stories
    ...big('RBI hikes repo rate by 50 basis points to curb inflation'),
    ...big('Sensex tumbles 900 points as crude oil prices surge'),
    ...big('GST council trims tax on medicines and insurance premiums'),
    ...big('India and Japan sign bullet train financing pact in Tokyo'),
    ...big('Russia and Ukraine agree to prisoner swap brokered by Turkey'),
    ...big('Nepal opposition calls nationwide strike over fuel prices'),
    ...big('Bangladesh interim government sets date for general election'),
    ...big('EU fines tech firm over competition breaches in Brussels'),
    // single-source informative stories
    item({ src: 'hindu-sci', hint: 'science-tech', title: 'Scientists map how coral reefs recover after marine heat stress' }),
    item({ src: 'hindu-health', hint: 'health', title: 'ICMR study links air quality to rising childhood asthma cases' }),
    item({ src: 'mongabay', hint: 'environment', title: 'Western Ghats frog species rediscovered after eighty years' }),
    item({ src: 'hindu-edu', hint: 'education', title: 'UGC drafts guidelines for four-year undergraduate degrees' }),
  ];
  const { stories } = run(items, { now: NOW, maxStories: 9 });
  const learning = ['science-tech', 'environment', 'health', 'education'];
  const isL = (s) => learning.includes(s.category);
  assert.equal(stories.filter(isL).length, 3, '34% of 9 slots reserved for informative stories');
  // never 3 non-learning cards in a row while learning ones remain
  const flags = stories.map(isL);
  const lastL = flags.lastIndexOf(true);
  for (let i = 2; i <= lastL; i++) assert.ok(flags[i] || flags[i - 1] || flags[i - 2], `run of 3 at ${i}`);
});

test('interleave keeps score order but spaces out learning stories', () => {
  const s = (name, l) => ({ name, l });
  const order = interleave([s('A'), s('B'), s('C'), s('D'), s('x', true), s('y', true)], (v) => v.l, 3).map((v) => v.name);
  assert.deepEqual(order, ['A', 'B', 'x', 'C', 'D', 'y']);
});

test("another country's election is world news, not Indian politics", () => {
  const it = item({ src: 'g', region: 'world', hint: 'world', title: 'Venezuela opposition leader returns for election campaign rally' });
  assert.equal(classify(it), 'world');
  assert.equal(classify(item({ src: 'h', title: 'BJP and Congress launch election campaign rally' })), 'politics');
});

test("a story's summary comes from the same article as its headline", () => {
  const items = [
    item({ src: 'hindu', title: 'Delimitation Bills: Lalu Prasad fumes over cross-voting by party MPs',
      summary: 'RJD chief Lalu Prasad said he would seek details from the Lok Sabha Speaker about MPs who cross-voted on the delimitation Bills on Wednesday.' }),
    item({ src: 'hindu', weight: 1, title: 'Prashant Kishor warns Congress over RJD alliance after cross-voting',
      summary: 'Mr. Kishor warned RJD alliance partner Congress and other parties in Bihar to think over their alliance with RJD after the cross-voting episode, at length.' }),
  ];
  const { stories } = run(items, { now: NOW, similarity: 0.05 }); // force one cluster
  const lalu = stories.find((s) => /Lalu/.test(s.title));
  assert.ok(lalu, 'Lalu story published');
  assert.match(lalu.summary, /Lalu Prasad/);
});

test('drops local events and keeps the noisy-headline check strict', () => {
  assert.ok(isNoise(item({ src: 'a', title: 'Ramakrishna Mission organises Purple Fair to celebrate persons with disabilities' })));
  assert.ok(isNoise(item({ src: 'a', title: "'Engineers must evolve'; 3-day tech fest begins at GMU Davangere" })));
  assert.ok(isNoise(item({ src: 'a', title: 'Former NASA contractor admits to stealing lunar rover wheel' })));
  assert.ok(!isNoise(item({ src: 'a', title: 'Neurological recovery possible despite loss of signals, finds study' })));
  assert.notEqual(classify(item({ src: 'a', title: 'Ramakrishna Mission hospital expands wing' })), 'science-tech');
  // headline is noise, the other outlet's wording isn't: still dropped
  const items = [
    item({ src: 'hindu', title: 'Fifteen die after consuming spurious liquor in Odisha' }),
    item({ src: 'ht', weight: 0.85, title: 'Fifteen dead in Odisha village; probe ordered into deaths' }),
    item({ src: 'x', title: 'RBI keeps repo rate unchanged amid inflation worries' }),
  ];
  const { stories } = run(items, { now: NOW, similarity: 0.05 }); // the two Odisha items form one cluster
  assert.ok(!stories.some((s) => /Odisha/.test(s.title)));
  assert.ok(stories.some((s) => /RBI/.test(s.title)));
});

test('product reviews are noise; foreign laws and El Niño are filed correctly', () => {
  assert.ok(isNoise(item({ src: 'a', title: 'Apple HomeView Review: The first piece of an Apple smart home ecosystem' })));
  assert.ok(!isNoise(item({ src: 'a', title: 'Supreme Court to review petition on electoral bonds' })));
  assert.equal(classify(item({ src: 'a', region: 'world', hint: 'world', title: 'Trump signs energy and infrastructure permitting Bill into law' })), 'world');
  assert.equal(classify(item({ src: 'a', region: 'world', hint: 'world', title: 'Supersized El Niño to persist into 2027, prolonging extreme weather risk: WMO' })), 'environment');
});
