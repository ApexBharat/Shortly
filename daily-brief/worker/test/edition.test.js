import test from 'node:test';
import assert from 'node:assert/strict';
import { FEEDS, KEYS } from '../src/config.js';
import { processEdition, startEdition } from '../src/edition.js';
import { validateStory, callLlm } from '../src/llm.js';
import worker from '../src/index.js';
import { anthropicReply, articleHtml, fakeFetch, fakeKv, goodStory, respond, rss } from './helpers.js';

const NOW = Date.parse('2026-12-08T02:30:00Z');
const quiet = () => {};

function feedsFor(perSection = 6) {
  return FEEDS.map((f, s) => [
    (u) => u === f.url,
    () => respond(rss(Array.from({ length: perSection }, (_, i) => ({
      title: `${f.section} story ${i} about topic${s}x${i} and more`,
      url: `https://www.thehindu.com/${f.section.toLowerCase()}/story-${i}.ece`,
      description: `Short description for ${f.section} ${i}.`,
      date: NOW - (i + s) * 1800e3,
    })))),
  ]);
}

function routes({ llm = () => anthropicReply(goodStory()), unsplash, premium = false } = {}) {
  return [
    ...feedsFor(),
    [/robots\.txt$/, () => respond('User-agent: *\nDisallow: /search\n')],
    [/thehindu\.com\/.*\.ece$/, () => respond(articleHtml({ premium }))],
    [/api\.anthropic\.com/, llm],
    [/api\.unsplash\.com\/search/, unsplash || (() => respond({ results: [{ color: '#336', alt_description: 'sea', urls: { regular: 'https://images.unsplash.com/r', small: 'https://images.unsplash.com/s' }, user: { name: 'Asha Rao', links: { html: 'https://unsplash.com/@asha' } }, links: { download_location: 'https://api.unsplash.com/photos/1/download' } }] }, { headers: { 'x-ratelimit-remaining': '40' } }))],
    [/api\.unsplash\.com\/photos/, () => respond({ url: 'x' })],
  ];
}

const env = (kv, extra = {}) => ({ BRIEF: kv, LLM_API_KEY: 'test-key', UNSPLASH_ACCESS_KEY: 'u', STORIES_PER_RUN: '10', ...extra });

async function runAll(e, fetchImpl) {
  await startEdition({ env: e, fetchImpl, now: NOW, log: quiet });
  let status;
  for (let i = 0; i < 10; i += 1) {
    status = await processEdition({ env: e, fetchImpl, now: NOW + (i + 1) * 300e3, log: quiet });
    if (!status.startsWith('progress')) break;
  }
  return status;
}

test('a full run picks 30 stories, writes them in chunks and publishes the edition', async () => {
  const kv = fakeKv();
  const f = fakeFetch(routes());
  const job = await startEdition({ env: env(kv), fetchImpl: f, now: NOW, log: quiet });
  assert.equal(job.queue.length, 30);
  assert.equal(await processEdition({ env: env(kv), fetchImpl: f, now: NOW + 300e3, log: quiet }), 'progress 10/30');
  assert.equal(kv.map.has(KEYS.latest), false, 'nothing is published mid-run');
  await processEdition({ env: env(kv), fetchImpl: f, now: NOW + 600e3, log: quiet });
  assert.equal(await processEdition({ env: env(kv), fetchImpl: f, now: NOW + 900e3, log: quiet }), 'published');
  const ed = JSON.parse(kv.map.get(KEYS.latest));
  assert.equal(ed.stories.length, 30);
  assert.equal(kv.map.has(KEYS.job), false);
  const s = ed.stories[0];
  assert.match(s.url, /^https:\/\/www\.thehindu\.com\//);
  assert.equal(s.image.credit.name, 'Asha Rao');
  assert.match(s.image.credit.link, /utm_source=daily_brief/);
  assert.ok(s.vocabulary.length >= 3);
  // No article text is kept anywhere in the published edition.
  assert.ok(!kv.map.get(KEYS.latest).includes('Officials from several ministries'));
  // Unsplash downloads are reported.
  assert.ok(f.calls.some((c) => c.url.includes('/photos/1/download')));
});

test('a failed run keeps the previous edition', async () => {
  const previous = JSON.stringify({ edition: 'old', stories: [] });
  const kv = fakeKv({ [KEYS.latest]: previous });
  const f = fakeFetch(routes({ llm: () => respond({ type: 'error', error: { type: 'invalid_request_error', message: 'boom' } }, { status: 400 }) }));
  assert.equal(await runAll(env(kv), f), 'kept-previous');
  assert.equal(kv.map.get(KEYS.latest), previous);
});

test('feeds down: no job starts and the previous edition stays', async () => {
  const kv = fakeKv({ [KEYS.latest]: '{"edition":"old"}' });
  const job = await startEdition({ env: env(kv), fetchImpl: fakeFetch([]), now: NOW, log: quiet });
  assert.equal(job, null);
  assert.equal(kv.map.has(KEYS.job), false);
  assert.equal(kv.map.get(KEYS.latest), '{"edition":"old"}');
});

test('premium articles are summarised from the RSS description only', async () => {
  const kv = fakeKv();
  const prompts = [];
  const f = fakeFetch(routes({ premium: true, llm: async (u, init) => { prompts.push(JSON.parse(init.body).messages[0].content); return anthropicReply(goodStory()); } }));
  await runAll(env(kv), f);
  assert.ok(prompts.length > 0);
  for (const p of prompts) assert.ok(!p.includes('Officials from several ministries') && p.includes('Short description'));
  assert.equal(JSON.parse(kv.map.get(KEYS.latest)).stories[0].premium, true);
});

test('copied text is rejected and retried once with feedback', async () => {
  const kv = fakeKv();
  const copied = goodStory({ summary: goodStory().summary + ' Officials from several ministries met on Tuesday to review the progress of the coastal programme.' });
  let n = 0;
  const bodies = [];
  const f = fakeFetch(routes({ llm: async (u, init) => { n += 1; bodies.push(JSON.parse(init.body)); return anthropicReply(n === 1 ? copied : goodStory()); } }));
  await startEdition({ env: env(kv, { STORIES_PER_RUN: '1' }), fetchImpl: f, now: NOW, log: quiet });
  await processEdition({ env: env(kv, { STORIES_PER_RUN: '1' }), fetchImpl: f, now: NOW + 300e3, log: quiet });
  assert.equal(n, 2);
  assert.match(bodies[1].messages[0].content, /copied word for word/);
  assert.equal(JSON.parse(kv.map.get(KEYS.job)).done.length, 1);
});

test('the Anthropic request uses structured output, low effort and the refusal fallback', async () => {
  let body;
  const f = fakeFetch([[/anthropic/, async (u, init) => { body = JSON.parse(init.body); return anthropicReply(goodStory()); }]]);
  await callLlm({ env: { LLM_API_KEY: 'k' }, fetchImpl: f, system: 's', user: 'u' });
  assert.equal(body.model, 'claude-opus-5-5');
  assert.equal(body.output_config.effort, 'low');
  assert.equal(body.output_config.format.type, 'json_schema');
  assert.equal(body.fallbacks, 'default');
  assert.match(new Headers(f.calls[0].init.headers).get('anthropic-beta'), /server-side-fallback-2026-07-01/);
  await callLlm({ env: { LLM_API_KEY: 'k', LLM_MODEL: 'claude-haiku-5-5' }, fetchImpl: f, system: 's', user: 'u' });
  assert.equal(body.fallbacks, undefined, 'no fallback where the model does not take one');
});

test('a refusal counts as a failure', async () => {
  const f = fakeFetch([[/anthropic/, () => anthropicReply('', 'refusal')]]);
  await assert.rejects(callLlm({ env: { LLM_API_KEY: 'k' }, fetchImpl: f, system: 's', user: 'u' }), /declined/);
});

test('openai and gemini adapters', async () => {
  const f = fakeFetch([
    [/openai/, () => respond({ choices: [{ message: { content: '{"a":1}' } }] })],
    [/generativelanguage/, () => respond({ candidates: [{ content: { parts: [{ text: '{"b":2}' }] } }] })],
  ]);
  assert.equal(await callLlm({ env: { LLM_API_KEY: 'k', LLM_PROVIDER: 'openai', LLM_MODEL: 'm' }, fetchImpl: f, system: 's', user: 'u' }), '{"a":1}');
  assert.equal(await callLlm({ env: { LLM_API_KEY: 'k', LLM_PROVIDER: 'gemini', LLM_MODEL: 'm' }, fetchImpl: f, system: 's', user: 'u' }), '{"b":2}');
  await assert.rejects(callLlm({ env: { LLM_API_KEY: 'k', LLM_PROVIDER: 'openai' }, fetchImpl: f, system: 's', user: 'u' }), /LLM_MODEL/);
});

test('validateStory keeps only vocabulary that appears in the summary', () => {
  const s = validateStory(goodStory({ vocabulary: [...goodStory().vocabulary, { word: 'absent', meaning: 'x', example: 'y' }] }));
  assert.deepEqual(s.vocabulary.map((v) => v.word), ['resilient', 'shield', 'steady']);
  assert.throws(() => validateStory(goodStory({ summary: 'Too short.' })), /words/);
});

test('photo quota: once Unsplash says the limit is near, later stories skip the search', async () => {
  const kv = fakeKv();
  let searches = 0;
  const f = fakeFetch(routes({ unsplash: () => { searches += 1; return respond({ results: [] }, { headers: { 'x-ratelimit-remaining': '1' } }); } }));
  await runAll(env(kv), f);
  assert.equal(searches, 1);
  assert.equal(JSON.parse(kv.map.get(KEYS.latest)).stories[5].image, null);
});

test('GET /api/latest serves the edition with CORS, 404 before the first one', async () => {
  const kv = fakeKv();
  const r1 = await worker.fetch(new Request('https://w.dev/api/latest'), { BRIEF: kv });
  assert.equal(r1.status, 404);
  kv.map.set(KEYS.latest, '{"edition":"e1","stories":[]}');
  const r2 = await worker.fetch(new Request('https://w.dev/api/latest'), { BRIEF: kv });
  assert.equal(r2.status, 200);
  assert.equal(r2.headers.get('access-control-allow-origin'), '*');
  assert.equal((await r2.json()).edition, 'e1');
  const r3 = await worker.fetch(new Request('https://w.dev/api/run', { method: 'POST' }), { BRIEF: kv, RUN_TOKEN: 't' });
  assert.equal(r3.status, 401);
});
