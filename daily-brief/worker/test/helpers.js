export function fakeKv(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    async get(key, type) {
      const v = map.get(key);
      if (v === undefined) return null;
      return type === 'json' ? JSON.parse(v) : v;
    },
    async put(key, value) {
      map.set(key, value);
    },
    async delete(key) {
      map.delete(key);
    },
  };
}

export function respond(body, { status = 200, headers = {} } = {}) {
  const isText = typeof body === 'string';
  return new Response(isText ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': isText ? 'text/plain' : 'application/json', ...headers },
  });
}

// routes: array of [test(url) => bool | RegExp, handler(url, init) => Response]
export function fakeFetch(routes) {
  const calls = [];
  const fn = async (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push({ url, init });
    for (const [match, handler] of routes) {
      if (match instanceof RegExp ? match.test(url) : match(url)) return handler(url, init);
    }
    return respond('not found', { status: 404 });
  };
  fn.calls = calls;
  return fn;
}

export function rss(items) {
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>Feed</title>${items
    .map((i) => `<item><title><![CDATA[${i.title}]]></title><link>${i.url}</link><description><![CDATA[${i.description || ''}]]></description><pubDate>${new Date(i.date).toUTCString()}</pubDate></item>`)
    .join('')}</channel></rss>`;
}

const PARA = 'Officials from several ministries met on Tuesday to review the progress of the coastal programme, which aims to protect fishing villages from erosion and rising tides across four states.';

export function articleHtml({ premium = false, paras = 8 } = {}) {
  const ld = { '@type': 'NewsArticle', isAccessibleForFree: !premium };
  return `<html><head><script type="application/ld+json">${JSON.stringify(ld)}</script></head><body>${Array.from({ length: paras }, (_, i) => `<p>${PARA} Paragraph number ${i}.</p>`).join('')}</body></html>`;
}

export function goodStory(extra = {}) {
  const summary = Array.from({ length: 4 }, () => 'The government has started a resilient new plan to shield seaside towns, and planners say the work will begin soon with local help and steady funding for many years ahead.').join(' ');
  return {
    title: 'Coastal plan moves ahead',
    emoji: '🌊',
    summary,
    backstory: 'Coastal erosion has worried planners for years. Several storms damaged homes. Earlier plans stalled.',
    why_it_matters: 'Millions of people live near the sea.',
    vocabulary: [
      { word: 'resilient', meaning: 'able to recover quickly', example: 'The bridge proved resilient in the storm.' },
      { word: 'shield', meaning: 'to protect', example: 'Trees shield the house from wind.' },
      { word: 'steady', meaning: 'regular and even', example: 'She kept a steady pace.' },
    ],
    image_keyword: 'coastline waves',
    ...extra,
  };
}

export function anthropicReply(obj, stop_reason = 'end_turn') {
  return respond({
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'claude-opus-5-5',
    content: [{ type: 'text', text: typeof obj === 'string' ? obj : JSON.stringify(obj) }],
    stop_reason,
    stop_details: null,
    usage: { input_tokens: 10, output_tokens: 10 },
  });
}
