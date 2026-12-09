import { words, wordCount } from './text.js';
import { copiedPhrases } from './originality.js';

const str = (v) => (typeof v === 'string' ? v.trim() : '');

function appearsIn(word, text) {
  const esc = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${esc}([^\\p{L}]|$)`, 'iu').test(text);
}

// Tidies the model's JSON and checks its shape. Throws with a reason the
// retry prompt passes back to the model.
export function validateStory(raw, sourceText = '') {
  const s = {
    title: str(raw.title),
    emoji: str(raw.emoji).slice(0, 8) || '📰',
    summary: str(raw.summary).replace(/\n{3,}/g, '\n\n'),
    backstory: str(raw.backstory),
    why_it_matters: str(raw.why_it_matters),
    image_keyword: str(raw.image_keyword).split(/\s+/).slice(0, 3).join(' '),
  };
  if (!s.title) throw new Error('the title is missing');
  // The source is a short RSS description: the summary may be about as
  // short, and a long one would have to be padded with guesses.
  const min = Math.min(40, Math.max(20, wordCount(sourceText)));
  const n = wordCount(s.summary);
  if (n < min) throw new Error(`the summary has ${n} words; it must have at least ${min}`);
  if (n > 120) throw new Error(`the summary has ${n} words; keep it under 80 and add nothing beyond the description`);
  if (!s.backstory) throw new Error('the backstory is missing');
  if (!s.why_it_matters) throw new Error('why_it_matters is missing');
  const vocab = Array.isArray(raw.vocabulary) ? raw.vocabulary : [];
  s.vocabulary = vocab
    .map((v) => ({ word: str(v?.word), meaning: str(v?.meaning), example: str(v?.example) }))
    .filter((v) => v.word && v.meaning && v.example && (appearsIn(v.word, s.summary) || appearsIn(v.word, sourceText)))
    .filter((v, i, all) => all.findIndex((x) => x.word.toLowerCase() === v.word.toLowerCase()) === i)
    .slice(0, 5);
  if (s.vocabulary.length < 2) throw new Error('the vocabulary words must come from the source text or your summary');
  return s;
}

// Words a summary may use without the source spelling them out.
const ALWAYS_OK = new Set(['india', 'indian', 'indians', 'prime', 'minister', 'chief', 'president', 'union']);

// A word counts as known if the source has it, or a spelling that shares
// its stem (Kerala / Keralam, Tamil Nadu's / Tamil Nadu).
function known(raw, srcWords) {
  const word = raw.replace(/['’]s$/, '');
  if (ALWAYS_OK.has(word) || srcWords.has(word) || srcWords.has(raw)) return true;
  if (word.length < 5) return false;
  for (const w of srcWords) {
    if (w.length >= 5 && (w.startsWith(word) || word.startsWith(w))) return true;
  }
  return false;
}

function numbers(text) {
  return (text.match(/\d[\d,.]*/g) || []).map((n) => n.replace(/[,.]+$/, '').replace(/,/g, ''));
}

// Names (capitalised words not at the start of a sentence).
function names(text) {
  const re = /(?<!(?:^|[.!?:;"“”‘’(\n])\s*)(?<![\p{L}'’-])[\p{Lu}][\p{L}'’-]{2,}/gu;
  return text.match(re) || [];
}

// Small models sometimes invent details. Numbers anywhere, and names in the
// summary and "why it matters", must come from the source text.
export function unsupported(story, source) {
  const srcWords = new Set(words(source));
  const srcNumbers = new Set(numbers(source));
  const bad = new Set();
  for (const field of [story.title, story.summary, story.backstory, story.why_it_matters]) {
    for (const n of numbers(field)) if (!srcNumbers.has(n)) bad.add(n);
  }
  for (const field of [story.summary, story.why_it_matters]) {
    for (const name of names(field)) {
      const parts = words(name);
      if (parts.some((p) => !known(p, srcWords))) bad.add(name);
    }
  }
  return [...bad];
}

// All checks for one story; returns the tidy story or throws.
export function checkStory(raw, sourceText, n = 8) {
  const s = validateStory(raw, sourceText);
  const copied = copiedPhrases(`${s.title} ${s.summary} ${s.backstory} ${s.why_it_matters}`, sourceText, n);
  if (copied.length) throw new Error(`these phrases were copied word for word from the source; reword them: "${copied.slice(0, 3).join('", "')}"`);
  const extra = unsupported(s, sourceText);
  if (extra.length) throw new Error(`these details are not in the source text; leave them out: ${extra.slice(0, 6).join(', ')}`);
  return s;
}
