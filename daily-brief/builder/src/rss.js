import { decodeEntities, stripTags } from './text.js';

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim() : '';
}

// Parses RSS 2.0 items. Images and full content are ignored on purpose:
// we use neither The Hindu's pictures nor its article text in output.
export function parseRss(xml, section) {
  const items = [];
  for (const m of xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)) {
    const block = m[0];
    const title = stripTags(tag(block, 'title'));
    const url = decodeEntities(tag(block, 'link') || tag(block, 'guid')).trim();
    if (!title || !/^https?:\/\//.test(url)) continue;
    const date = new Date(tag(block, 'pubDate') || tag(block, 'dc:date'));
    items.push({
      section,
      title,
      url,
      description: stripTags(tag(block, 'description')),
      publishedAt: Number.isNaN(date.getTime()) ? null : date.toISOString(),
    });
  }
  return items;
}

export async function fetchFeed(feed, fetchImpl, userAgent) {
  const res = await fetchImpl(feed.url, { headers: { 'user-agent': userAgent, accept: 'application/rss+xml, application/xml, text/xml' } });
  if (!res.ok) throw new Error(`${feed.section} feed: HTTP ${res.status}`);
  return parseRss(await res.text(), feed.section);
}
