// Usage:
//   node src/cli.js check                 prints due=true|false (and writes it to $GITHUB_OUTPUT)
//   node src/cli.js build --model FILE --out DIR [--limit N]
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { EDITION_URL } from './config.js';
import { currentSlot, isDue } from './slots.js';
import { buildEdition } from './edition.js';
import { createWriter } from './writer.js';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

async function check() {
  let published = null;
  try {
    const res = await fetch(EDITION_URL, { cache: 'no-store' });
    if (res.ok) published = await res.json();
  } catch {
    /* no edition yet */
  }
  const due = isDue(published);
  console.log(`current slot ${currentSlot()}, published slot ${published?.slot ?? 'none'}: due=${due}`);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `due=${due}\n`);
}

async function build() {
  const modelPath = opt('model') || process.env.BRIEF_MODEL;
  const out = opt('out') || 'out';
  const limit = Number(opt('limit')) || undefined;
  if (!modelPath) throw new Error('Pass --model path/to/model.gguf');
  const writer = await createWriter(modelPath);
  try {
    const { edition, stories, report } = await buildEdition({ writer, config: { limit } });
    if (args.includes('--print')) console.log(JSON.stringify(stories, null, 2));
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
    if (!edition) {
      console.log(`No new edition: ${report.reason}. The previous edition stays.`);
      return;
    }
    writeFileSync(join(out, 'edition.json'), JSON.stringify(edition));
    console.log(`Edition ready: ${edition.stories.length} stories.`);
  } finally {
    await writer.close();
  }
}

const cmd = args[0];
(cmd === 'check' ? check() : cmd === 'build' ? build() : Promise.reject(new Error('Use "check" or "build"'))).catch((err) => {
  console.error(err);
  process.exit(1);
});
