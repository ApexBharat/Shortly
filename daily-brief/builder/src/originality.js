import { words } from './text.js';

// Finds runs of n or more words that appear in both texts, so copied
// sentences can be rejected. Returns the copied phrases (n words each).
export function copiedPhrases(output, source, n = 8) {
  const src = words(source);
  const grams = new Set();
  for (let i = 0; i + n <= src.length; i += 1) grams.add(src.slice(i, i + n).join(' '));
  const out = words(output);
  const hits = [];
  for (let i = 0; i + n <= out.length; i += 1) {
    const g = out.slice(i, i + n).join(' ');
    if (grams.has(g)) hits.push(g);
  }
  return hits;
}
