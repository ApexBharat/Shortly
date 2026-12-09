// Pure helpers (unit tested in test/format.test.js).

export function wordCount(s = '') {
  return (s.match(/[\p{L}\p{N}]+/gu) || []).length;
}

export function readingMinutes(story) {
  const text = [story.summary, story.backstory, story.why_it_matters, ...(story.vocabulary || []).flatMap((v) => [v.meaning, v.example])].join(' ');
  return Math.max(1, Math.round(wordCount(text) / 200));
}

export function updatedLabel(iso, locale, timeZone) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const time = new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', hour12: true, timeZone }).format(d);
  return `Updated at ${time.replace(/\s?(am|pm)$/i, (m) => m.toUpperCase())}`;
}

export function dateLabel(iso, locale, timeZone) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(d);
}

export function paragraphs(text = '') {
  return text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
}

// Splits a paragraph into plain and vocabulary segments. Each vocabulary
// word is marked once per story (its first appearance).
export function highlight(text, vocabulary = [], seen = new Set()) {
  const items = vocabulary
    .map((v, index) => ({ word: v.word, index }))
    .filter((v) => v.word && !seen.has(v.index))
    .sort((a, b) => b.word.length - a.word.length);
  if (!items.length) return [{ text }];
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(?<![\\p{L}])(${items.map((v) => esc(v.word)).join('|')})(?![\\p{L}])`, 'giu');
  const out = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const item = items.find((v) => v.word.toLowerCase() === m[0].toLowerCase());
    if (!item || seen.has(item.index)) continue;
    seen.add(item.index);
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ text: m[0], vocab: item.index });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

const SECTION_HUES = { National: [24, 350], World: [212, 248], Business: [158, 188], Science: [268, 300], Sport: [38, 8], Editorial: [220, 200] };

export function sectionGradient(section = '') {
  let [a, b] = SECTION_HUES[section] || [];
  if (a === undefined) {
    let h = 0;
    for (const c of section) h = (h * 31 + c.charCodeAt(0)) % 360;
    [a, b] = [h, (h + 40) % 360];
  }
  return `linear-gradient(135deg, hsl(${a} 70% 58%), hsl(${b} 62% 42%))`;
}

export function sectionsOf(edition) {
  const list = edition?.sections?.length ? edition.sections : [...new Set((edition?.stories || []).map((s) => s.section))];
  return list.filter((s) => edition.stories.some((x) => x.section === s));
}
