// Entry point: fetch every source, rank, and write data/news.json for the app.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchAll } from './feeds.js';
import { run } from './pipeline.js';
import { CATEGORY_LABELS } from './rules.js';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(process.env.SHORTLY_OUT_DIR || resolve(here, '../../data'));

const { sources } = JSON.parse(await readFile(resolve(here, '../sources.json'), 'utf8'));
const started = Date.now();
const { items, report } = await fetchAll(sources);
const { stories, stats } = run(items, { now: started });

const okFeeds = report.filter((r) => r.ok).length;
const output = {
  generatedAt: new Date(started).toISOString(),
  windowHours: 24,
  categories: CATEGORY_LABELS,
  stories,
};
const runReport = {
  generatedAt: output.generatedAt,
  durationMs: Date.now() - started,
  feeds: { ok: okFeeds, failed: report.length - okFeeds, details: report },
  ...stats,
};

await mkdir(outDir, { recursive: true });
await writeFile(resolve(outDir, 'news.json'), JSON.stringify(output, null, 2));
await writeFile(resolve(outDir, 'report.json'), JSON.stringify(runReport, null, 2));

console.log(`Feeds: ${okFeeds}/${report.length} ok`);
report.filter((r) => !r.ok).forEach((r) => console.log(`  FAILED ${r.id}: ${r.error}`));
console.log(`Items: ${stats.fetched} fetched, ${stats.last24h} in last 24h, ${stats.noiseItems} flagged noise`);
console.log(`Stories: ${stats.clusters} clusters, ${stats.droppedAsNoise} dropped as noise, ${stats.published} published`);
console.log('By category:', stats.byCategory);
stories.forEach((s, i) => console.log(`${i + 1}. [${s.category}] (${s.sourceCount} src: ${s.sources.map((x) => x.name).join(', ')}) ${s.title}`));

// Fail the job only if almost nothing worked, so one dead feed never blocks publishing.
if (okFeeds < Math.ceil(sources.length / 3) || stories.length < 5) {
  console.error('Too few feeds or stories; not publishing this run.');
  process.exit(1);
}
