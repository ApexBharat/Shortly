import test from 'node:test';
import assert from 'node:assert/strict';
import { FEEDS } from '../src/config.js';
import { buildEdition } from '../src/edition.js';
import { checkStory, unsupported, validateStory } from '../src/checks.js';
import { currentSlot, isDue } from '../src/slots.js';
import { articleHtml, fakeFetch, goodStory, respond, rss } from './helpers.js';

const NOW = Date.parse('2026-12-08T02:30:00Z');
const quiet = () => {};
const clock = () => NOW;

function routes({ premium = false } = {}) {
  return [
    ...FEEDS.map((f, s) => [
      (u) => u === f.url,
      () => respond(rss(Array.from({ length: 6 }, (_, i) => ({
        title: `${f.section} story ${i} about topic${s}x${i} and more`,
        url: `https://www.thehindu.com/${f.section.toLowerCase()}/story-${i}.ece`,
        description: `Short description for ${f.section} ${i}.`,
        date: NOW - (i + s) * 1800e3,
      })))),
    ]),
    [/robots\.txt$/, () => respond('User-agent: *\nDisallow: /search\n')],
    [/thehindu\.com\/.*\.ece$/, () => respond(articleHtml({ premium }))],
  ];
}

function fakeWriter(answer = () => goodStory()) {
  const prompts = [];
  return {
    prompts,
    async write(system, user) {
      prompts.push(user);
      const a = answer(prompts.length, user);
      return typeof a === 'string' ? a : JSON.stringify(a);
    },
  };
}

test('builds an edition of 30 checked stories, keeping no article text', async () => {
  const writer = fakeWriter();
  const { edition, report } = await buildEdition({ writer, fetchImpl: fakeFetch(routes()), now: clock, log: quiet });
  assert.equal(edition.stories.length, 30);
  assert.equal(report.stories.filter((s) => s.ok).length, 30);
  assert.equal(edition.slot, '2026-12-08T02:30:00.000Z');
  const s = edition.stories[0];
  assert.match(s.url, /^https:\/\/www\.thehindu\.com\//);
  assert.ok(s.vocabulary.length >= 3);
  assert.equal(s.image, undefined, 'no photos: the app draws a cover');
  assert.ok(!JSON.stringify(edition).includes('Officials from several ministries'));
  assert.ok(writer.prompts[0].includes('Officials from several ministries'), 'the model does see the article');
});

test('too few good stories: no edition, so the previous one stays', async () => {
  const { edition, report } = await buildEdition({ writer: fakeWriter(() => 'not json'), fetchImpl: fakeFetch(routes()), now: clock, log: quiet });
  assert.equal(edition, null);
  assert.match(report.reason, /only 0 stories/);
});

test('feeds down: no edition', async () => {
  const { edition } = await buildEdition({ writer: fakeWriter(), fetchImpl: fakeFetch([]), now: clock, log: quiet });
  assert.equal(edition, null);
});

test('premium articles are summarised from the RSS description only', async () => {
  const writer = fakeWriter();
  const { edition } = await buildEdition({ writer, fetchImpl: fakeFetch(routes({ premium: true })), now: clock, log: quiet, config: { limit: 3 } });
  for (const p of writer.prompts) assert.ok(!p.includes('Officials from several ministries') && p.includes('Short description'));
  assert.equal(edition.stories[0].premium, true);
});

test('the headline counts as source for the checks', async () => {
  const writer = fakeWriter(() => goodStory({ why_it_matters: 'It is about topic0x0 and 1.5 things.' }));
  const routesWithNumber = routes({ premium: true });
  const { edition } = await buildEdition({ writer, fetchImpl: fakeFetch(routesWithNumber), now: clock, log: quiet, config: { limit: 1 } });
  assert.equal(edition, null, 'the number is in neither headline nor text');
  const ok = fakeWriter(() => goodStory({ why_it_matters: 'It is about National story 0 and more.' }));
  const r2 = await buildEdition({ writer: ok, fetchImpl: fakeFetch(routesWithNumber), now: clock, log: quiet, config: { limit: 1 } });
  assert.equal(r2.edition.stories.length, 1);
});

test('a rejected answer is retried once with the reason', async () => {
  const copied = goodStory({ summary: goodStory().summary + ' Officials from several ministries met on Tuesday to review the progress of the coastal programme.' });
  const writer = fakeWriter((n) => (n === 1 ? copied : goodStory()));
  const { edition } = await buildEdition({ writer, fetchImpl: fakeFetch(routes()), now: clock, log: quiet, config: { limit: 1 } });
  assert.equal(writer.prompts.length, 2);
  assert.match(writer.prompts[1], /copied word for word/);
  assert.equal(edition.stories.length, 1);
});

test('the time budget stops new stories but publishes what is done', async () => {
  let t = NOW;
  const { edition } = await buildEdition({
    writer: fakeWriter(),
    fetchImpl: fakeFetch(routes()),
    now: () => (t += 60e3),
    log: quiet,
    config: { timeBudgetMinutes: 60 },
  });
  assert.ok(edition.stories.length >= 10 && edition.stories.length < 30);
});

test('checks: invented numbers and names are caught, source ones pass', () => {
  const source = 'The Reserve Bank of India kept the repo rate at 6.5% on Friday, Governor Sanjay Malhotra said.';
  const base = goodStory();
  assert.deepEqual(unsupported({ ...base, summary: 'The Reserve Bank held its rate at 6.5% as Malhotra explained.' }, source), []);
  assert.deepEqual(unsupported({ ...base, summary: 'The bank held the rate, said Ravi Kumar, for 2027.', backstory: 'It began in 2019.' }, source).sort(), ['2019', '2027', 'Kumar', 'Ravi'].sort());
  // Spelling variants that share a stem pass (Kerala / Keralam).
  assert.deepEqual(unsupported({ ...base, summary: 'Rates matter in Kerala, said Malhotra.' }, `${source} Keralam`), []);
  // Possessives and common titles pass.
  assert.deepEqual(unsupported({ ...base, summary: 'The bank and Prime Minister Malhotra’s view matter.' }, source), []);
  // Sentence starts are not names.
  assert.deepEqual(unsupported({ ...base, summary: 'Rates stayed put. Borrowers will notice.' }, source), []);
});

test('validateStory keeps only vocabulary that appears in the summary', () => {
  const s = validateStory(goodStory({ vocabulary: [...goodStory().vocabulary, { word: 'absent', meaning: 'x', example: 'y' }] }));
  assert.deepEqual(s.vocabulary.map((v) => v.word), ['resilient', 'shield', 'steady']);
  assert.throws(() => validateStory(goodStory({ summary: 'Too short.' })), /words/);
  // A word from the source counts even if the summary didn't use it.
  assert.equal(validateStory(goodStory({ vocabulary: [...goodStory().vocabulary.slice(0, 1), { word: 'erosion', meaning: 'x', example: 'y' }] }), 'coastal erosion').vocabulary.length, 2);
  // A short source allows a short summary, but not a two-word one.
  const brief = 'Officials met to review the coastal plan for fishing villages, which aims to protect homes from erosion and high tides in four states this year.';
  const short = { ...goodStory(), summary: 'Officials reviewed a resilient plan to shield seaside villages from erosion and tides in several states, aiming for steady progress across the coast this year and the next.' };
  assert.equal(validateStory(short, brief).summary, short.summary);
  assert.throws(() => checkStory(goodStory(), 'source with 1999 in it', 8) && checkStory(goodStory({ backstory: 'In 2001 it began.' }), 'x', 8), /not in the source/);
});

test('slots: 00:00, 08:00 and 16:00 IST; due when a newer slot started', () => {
  assert.equal(currentSlot(Date.parse('2026-12-08T02:29:00Z')), '2026-12-07T18:30:00.000Z');
  assert.equal(currentSlot(Date.parse('2026-12-08T02:30:00Z')), '2026-12-08T02:30:00.000Z');
  assert.equal(currentSlot(Date.parse('2026-12-08T12:00:00Z')), '2026-12-08T10:30:00.000Z');
  assert.equal(currentSlot(Date.parse('2026-12-08T18:00:00Z')), '2026-12-08T10:30:00.000Z');
  assert.equal(currentSlot(Date.parse('2026-12-08T19:00:00Z')), '2026-12-08T18:30:00.000Z');
  const now = Date.parse('2026-12-08T05:00:00Z');
  assert.equal(isDue(null, now), true);
  assert.equal(isDue({ slot: '2026-12-08T02:30:00.000Z' }, now), false);
  assert.equal(isDue({ slot: '2026-12-07T18:30:00.000Z' }, now), true);
});
