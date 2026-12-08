import { KEYS, START_CRON } from './config.js';
import { processEdition, startEdition } from './edition.js';

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, OPTIONS',
  'access-control-allow-headers': 'content-type',
};

function json(body, status = 200, extra = {}) {
  return new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...CORS, ...extra },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    if (url.pathname === '/api/latest' && request.method === 'GET') {
      const edition = await env.BRIEF.get(KEYS.latest);
      if (!edition) return json({ error: 'No edition yet. The first one appears after the next scheduled run.' }, 404);
      return json(edition, 200, { 'cache-control': 'public, max-age=300' });
    }

    if (url.pathname === '/api/status' && request.method === 'GET') {
      const job = await env.BRIEF.get(KEYS.job, 'json');
      return json(job ? { running: true, id: job.id, done: job.cursor, total: job.queue.length } : { running: false }, 200, { 'cache-control': 'no-store' });
    }

    // Manual start, e.g. for the first edition: needs RUN_TOKEN to be set.
    if (url.pathname === '/api/run' && request.method === 'POST') {
      if (!env.RUN_TOKEN || request.headers.get('authorization') !== `Bearer ${env.RUN_TOKEN}`) return json({ error: 'unauthorized' }, 401);
      const job = await startEdition({ env });
      return json(job ? { started: job.id, stories: job.queue.length } : { started: false }, job ? 202 : 503);
    }

    return json({ error: 'not found' }, 404);
  },

  async scheduled(event, env, ctx) {
    const task = event.cron === START_CRON ? startEdition({ env }) : processEdition({ env });
    ctx.waitUntil(task.then((r) => console.log('cron', event.cron, typeof r === 'string' ? r : 'started')));
  },
};
