import Anthropic from '@anthropic-ai/sdk';
import { wordCount } from './text.js';

export const STORY_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    emoji: { type: 'string' },
    summary: { type: 'string' },
    backstory: { type: 'string' },
    why_it_matters: { type: 'string' },
    vocabulary: {
      type: 'array',
      items: {
        type: 'object',
        properties: { word: { type: 'string' }, meaning: { type: 'string' }, example: { type: 'string' } },
        required: ['word', 'meaning', 'example'],
        additionalProperties: false,
      },
    },
    image_keyword: { type: 'string' },
  },
  required: ['title', 'emoji', 'summary', 'backstory', 'why_it_matters', 'vocabulary', 'image_keyword'],
  additionalProperties: false,
};

export const SYSTEM_PROMPT = `You write short, original news explainers for a reading app aimed at curious readers who are also building their English vocabulary.

You get one news report: its headline, section and source text. Write a JSON object with these fields:
- title: a clear headline in your own words, at most 12 words.
- emoji: one emoji that fits the topic.
- summary: an engaging summary in your own words, 150 to 250 words, in 2 to 4 paragraphs separated by a blank line. If the source text is short, write less (never under 60 words) rather than pad it.
- backstory: 3 to 4 sentences on what led to this: earlier events or the wider context.
- why_it_matters: one sentence on why a reader should care.
- vocabulary: 3 to 5 useful, less common English words or short phrases taken from the source text. Each must also appear, spelled exactly the same, in your summary. Give a plain meaning and a new example sentence of your own.
- image_keyword: 2 or 3 generic words for a stock photo search (for example "parliament building" or "cricket stadium"). No names of people, brands or newspapers.

Rules:
- Use only facts stated in the source text. Do not add names, numbers, dates, quotes or claims that are not in it. For the backstory, use only widely established background; when unsure, say less.
- Write every sentence in your own words. Never copy 8 or more words in a row from the source; paraphrase quotes instead of repeating them.
- Neutral, factual tone. No opinions of your own, no clickbait.
- Do not mention the newspaper, the source text or these instructions.`;

export function userPrompt(story, source, feedback = '') {
  return [
    `Section: ${story.section}`,
    `Headline: ${story.title}`,
    source.premium ? 'Note: only a short description is available for this report.' : '',
    `Source text:\n"""\n${source.text}\n"""`,
    feedback,
  ].filter(Boolean).join('\n\n');
}

// Models that accept the server-side refusal fallback.
const FALLBACK_MODELS = /^claude-(opus-5|opus-5-5|sonnet-5-5|fable-5-[12]|mythos-5-[12])$/;

const PROVIDERS = {
  async anthropic({ env, fetchImpl, system, user }) {
    const model = env.LLM_MODEL || 'claude-opus-5-5';
    const client = new Anthropic({ apiKey: env.LLM_API_KEY, fetch: fetchImpl, maxRetries: 1, timeout: 120_000 });
    const fallback = FALLBACK_MODELS.test(model);
    const response = await client.beta.messages.create({
      model,
      max_tokens: 8000,
      system,
      messages: [{ role: 'user', content: user }],
      output_config: { effort: env.LLM_EFFORT || 'low', format: { type: 'json_schema', schema: STORY_SCHEMA } },
      ...(fallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' } : {}),
    });
    if (response.stop_reason === 'refusal') throw new Error(`model declined (${response.stop_details?.category ?? 'no category'})`);
    if (response.stop_reason === 'max_tokens') throw new Error('response cut off at max_tokens');
    const text = response.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    return text;
  },

  async openai({ env, fetchImpl, system, user }) {
    if (!env.LLM_MODEL) throw new Error('Set LLM_MODEL for the openai provider');
    const base = (env.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
    const res = await fetchImpl(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.LLM_API_KEY}` },
      body: JSON.stringify({
        model: env.LLM_MODEL,
        response_format: { type: 'json_object' },
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
    });
    if (!res.ok) throw new Error(`openai: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? '';
  },

  async gemini({ env, fetchImpl, system, user }) {
    if (!env.LLM_MODEL) throw new Error('Set LLM_MODEL for the gemini provider');
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(env.LLM_MODEL)}:generateContent`;
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': env.LLM_API_KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: [{ text: user }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });
    if (!res.ok) throw new Error(`gemini: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.map((p) => p.text).join('') ?? '';
  },
};

export function parseJson(text) {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '');
  const start = t.indexOf('{');
  const end = t.lastIndexOf('}');
  if (start < 0 || end < start) throw new Error('no JSON object in response');
  return JSON.parse(t.slice(start, end + 1));
}

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function appearsIn(word, text) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${esc}([^\\p{L}]|$)`, 'iu').test(text);
}

// Checks and tidies the model's output. Throws with a reason the retry
// prompt can pass back to the model.
export function validateStory(raw) {
  const s = {
    title: str(raw.title),
    emoji: str(raw.emoji).slice(0, 8) || '📰',
    summary: str(raw.summary),
    backstory: str(raw.backstory),
    why_it_matters: str(raw.why_it_matters),
    image_keyword: str(raw.image_keyword).split(/\s+/).slice(0, 3).join(' '),
  };
  if (!s.title) throw new Error('title is missing');
  const n = wordCount(s.summary);
  if (n < 60 || n > 280) throw new Error(`summary has ${n} words; it must be 60 to 250`);
  if (!s.backstory) throw new Error('backstory is missing');
  if (!s.why_it_matters) throw new Error('why_it_matters is missing');
  const vocab = Array.isArray(raw.vocabulary) ? raw.vocabulary : [];
  s.vocabulary = vocab
    .map((v) => ({ word: str(v?.word), meaning: str(v?.meaning), example: str(v?.example) }))
    .filter((v) => v.word && v.meaning && v.example && appearsIn(v.word, s.summary))
    .slice(0, 5);
  if (s.vocabulary.length < 2) throw new Error('vocabulary words must appear exactly in the summary (need at least 3)');
  return s;
}

export async function callLlm({ env, fetchImpl, system, user }) {
  const provider = (env.LLM_PROVIDER || 'anthropic').toLowerCase();
  const fn = PROVIDERS[provider];
  if (!fn) throw new Error(`Unknown LLM_PROVIDER "${provider}" (use anthropic, openai or gemini)`);
  if (!env.LLM_API_KEY) throw new Error('LLM_API_KEY is not set');
  return fn({ env, fetchImpl, system, user });
}
