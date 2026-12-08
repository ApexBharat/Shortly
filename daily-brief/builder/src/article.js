import { clipWords, decodeEntities, stripTags, wordCount } from './text.js';

// robots.txt: returns the Disallow paths that apply to us (our own agent
// group if present, else "*"). Allow rules are honoured when more specific.
export function parseRobots(txt, agent = 'dailybriefbot') {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim();
    const m = line.match(/^([a-z-]+)\s*:\s*(.*)$/i);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const value = m[2].trim();
    if (key === 'user-agent') {
      if (!lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else {
      lastWasAgent = false;
      if (current && (key === 'disallow' || key === 'allow') && value) current.rules.push({ allow: key === 'allow', path: value });
    }
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== '*' && agent.includes(a)));
  const any = groups.find((g) => g.agents.includes('*'));
  return (mine || any || { rules: [] }).rules;
}

function ruleMatches(rulePath, path) {
  const re = new RegExp('^' + rulePath.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'));
  return re.test(path);
}

export function allowedByRobots(rules, url) {
  let path;
  try {
    const u = new URL(url);
    path = u.pathname + u.search;
  } catch {
    return false;
  }
  let best = null;
  for (const r of rules) {
    if (ruleMatches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r;
  }
  return !best || best.allow;
}

export async function loadRobots(site, fetchImpl, userAgent) {
  try {
    const res = await fetchImpl(`${site}/robots.txt`, { headers: { 'user-agent': userAgent } });
    if (res.status >= 400 && res.status < 500) return [];
    if (!res.ok) return null; // unknown: be safe, don't fetch articles
    return parseRobots(await res.text());
  } catch {
    return null;
  }
}

function jsonLdBlocks(html) {
  const out = [];
  for (const m of html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const data = JSON.parse(m[1].trim());
      const list = Array.isArray(data) ? data : data['@graph'] || [data];
      out.push(...list.filter((x) => x && typeof x === 'object'));
    } catch {
      /* malformed JSON-LD is common; skip it */
    }
  }
  return out;
}

// Premium (paywalled) pages are marked isAccessibleForFree=false in their
// structured data. Returns the sign found, or '' for a free page.
export function premiumSign(html, url = '') {
  if (/\/premium\//i.test(url)) return 'premium URL';
  const block = jsonLdBlocks(html).find((b) => b.isAccessibleForFree === false || String(b.isAccessibleForFree).toLowerCase() === 'false');
  if (block) return `JSON-LD ${block['@type'] || 'block'} isAccessibleForFree=false${block.hasPart ? ' (with paywalled part)' : ''}`;
  if (/["']?isAccessibleForFree["']?\s*:\s*["']?false/i.test(html)) return 'isAccessibleForFree=false in page';
  return '';
}

export function isPremium(html, url = '') {
  return premiumSign(html, url) !== '';
}

export function extractText(html) {
  for (const b of jsonLdBlocks(html)) {
    if (typeof b.articleBody === 'string' && wordCount(b.articleBody) > 0) return stripTags(decodeEntities(b.articleBody));
  }
  const paras = [];
  for (const m of html.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)) {
    const t = stripTags(m[1]);
    if (wordCount(t) >= 12) paras.push(t);
  }
  return paras.join('\n\n');
}

// Returns the text the LLM may work from. The article text lives only in
// memory for one story and is never saved or returned to readers.
export async function sourceText(story, { fetchImpl, robots, config }) {
  const fallback = (reason) => ({ text: story.description, premium: false, from: 'rss', reason });
  if (!robots) return fallback('robots.txt unavailable');
  if (!allowedByRobots(robots, story.url)) return fallback('robots.txt disallows');
  try {
    const res = await fetchImpl(story.url, { headers: { 'user-agent': config.userAgent, accept: 'text/html' } });
    if (!res.ok) return fallback(`HTTP ${res.status}`);
    const html = (await res.text()).slice(0, 600_000);
    const sign = premiumSign(html, story.url);
    if (sign) return { text: story.description, premium: true, from: 'rss', reason: `premium: ${sign}` };
    const text = extractText(html);
    const n = wordCount(text);
    if (n < config.minArticleWords) return fallback(`only ${n} words found in the page`);
    return { text: clipWords(text, config.maxSourceWords), premium: false, from: 'article', reason: `${n} words` };
  } catch (err) {
    return fallback(`fetch failed: ${err.message}`);
  }
}
