// Fetch and parse RSS 2.0, RSS 1.0 (RDF) and Atom feeds into one item shape.
import { XMLParser } from 'fast-xml-parser';

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@',
  textNodeName: '#text',
  processEntities: true,
  htmlEntities: true,
  isArray: (name) => ['item', 'entry', 'category', 'link', 'media:content', 'media:thumbnail'].includes(name),
});

const asArray = (v) => (v == null ? [] : Array.isArray(v) ? v : [v]);
const text = (v) => {
  if (v == null) return '';
  if (typeof v === 'string' || typeof v === 'number') return String(v);
  if (typeof v === 'object' && '#text' in v) return String(v['#text']);
  return '';
};

export function stripHtml(html) {
  return String(html || '')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickLink(raw) {
  // Atom: <link href rel="alternate">; RSS: <link>url</link>
  for (const l of asArray(raw.link)) {
    if (typeof l === 'string') return l.trim();
    if (l && l['@href'] && (!l['@rel'] || l['@rel'] === 'alternate')) return l['@href'].trim();
    if (l && l['#text']) return String(l['#text']).trim();
  }
  if (raw.guid && /^https?:/.test(text(raw.guid))) return text(raw.guid).trim();
  return '';
}

function pickImage(raw) {
  for (const key of ['media:content', 'media:thumbnail']) {
    for (const m of asArray(raw[key])) {
      if (m && m['@url'] && (!m['@medium'] || m['@medium'] === 'image')) return m['@url'];
    }
  }
  const enc = raw.enclosure;
  if (enc && enc['@url'] && /^image\//.test(enc['@type'] || 'image/')) return enc['@url'];
  const html = text(raw['content:encoded']) || text(raw.description);
  const m = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  return m ? m[1] : null;
}

function pickDate(raw) {
  const s = text(raw.pubDate) || text(raw.published) || text(raw.updated) || text(raw['dc:date']) || text(raw.isoDate);
  const d = s ? new Date(s) : null;
  return d && !isNaN(d) ? d : null;
}

/** Parse feed XML into normalised items. Exported for tests. */
export function parseFeed(xml, source) {
  const doc = parser.parse(xml);
  const rawItems =
    asArray(doc?.rss?.channel?.item).length ? asArray(doc.rss.channel.item)
    : asArray(doc?.feed?.entry).length ? asArray(doc.feed.entry)
    : asArray(doc?.['rdf:RDF']?.item);

  return rawItems.map((raw) => {
    const summaryHtml = text(raw.description) || text(raw.summary) || text(raw.content) || text(raw['content:encoded']);
    return {
      sourceId: source.id,
      sourceName: source.name,
      region: source.region,
      foreign: Boolean(source.foreign),
      weight: source.weight ?? 0.8,
      categoryHint: source.category || null,
      title: stripHtml(text(raw.title)),
      summary: stripHtml(summaryHtml),
      link: pickLink(raw),
      image: pickImage(raw),
      feedCategories: asArray(raw.category).map((c) => stripHtml(text(c) || c?.['@term'] || '')).filter(Boolean),
      publishedAt: pickDate(raw),
    };
  }).filter((i) => i.title && i.link);
}

export async function fetchSource(source, { timeoutMs = 20000 } = {}) {
  const res = await fetch(source.url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: {
      'User-Agent': 'ShortlyNewsBot/1.0 (+https://github.com/ApexBharat/shortly)',
      Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.5',
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return parseFeed(await res.text(), source);
}

/** Fetch all sources in parallel; one broken feed never stops the run. */
export async function fetchAll(sources) {
  const results = await Promise.allSettled(sources.map((s) => fetchSource(s)));
  const items = [];
  const report = [];
  results.forEach((r, i) => {
    const s = sources[i];
    if (r.status === 'fulfilled') {
      items.push(...r.value);
      report.push({ id: s.id, ok: true, items: r.value.length });
    } else {
      report.push({ id: s.id, ok: false, error: String(r.reason?.message || r.reason) });
    }
  });
  return { items, report };
}
