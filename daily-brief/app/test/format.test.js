import test from 'node:test';
import assert from 'node:assert/strict';
import { highlight, paragraphs, readingMinutes, sectionGradient, sectionsOf, updatedLabel } from '../src/format.js';

test('updatedLabel shows the edition time like "Updated at 08:00 AM"', () => {
  assert.equal(updatedLabel('2026-12-08T02:30:00Z', 'en-IN', 'Asia/Kolkata'), 'Updated at 08:00 AM');
  assert.equal(updatedLabel('2026-12-08T10:30:00Z', 'en-US', 'Asia/Kolkata'), 'Updated at 04:00 PM');
  assert.equal(updatedLabel('nope'), '');
});

test('readingMinutes is at least 1 and grows with length', () => {
  assert.equal(readingMinutes({ summary: 'short' }), 1);
  assert.equal(readingMinutes({ summary: 'word '.repeat(600) }), 3);
});

test('paragraphs splits on blank lines', () => {
  assert.deepEqual(paragraphs('One.\n\nTwo.\n \nThree.'), ['One.', 'Two.', 'Three.']);
});

test('highlight marks each vocabulary word once, whole words only, any case', () => {
  const vocab = [{ word: 'onset' }, { word: 'criteria' }];
  const seen = new Set();
  const a = highlight('The Onset of rain; onsets are not onset again. Criteria matter.', vocab, seen);
  assert.deepEqual(a.filter((s) => s.vocab !== undefined).map((s) => [s.text, s.vocab]), [['Onset', 0], ['Criteria', 1]]);
  assert.equal(a.map((s) => s.text).join(''), 'The Onset of rain; onsets are not onset again. Criteria matter.');
  // Already marked in an earlier paragraph: not marked again.
  assert.equal(highlight('onset', vocab, seen).length, 1);
  assert.equal(highlight('onset', vocab, seen)[0].vocab, undefined);
});

test('highlight handles phrases and regex characters safely', () => {
  const out = highlight('A rate (cut) and a policy rate.', [{ word: 'rate (cut)' }, { word: 'policy rate' }]);
  assert.deepEqual(out.filter((s) => s.vocab !== undefined).map((s) => s.text), ['rate (cut)', 'policy rate']);
});

test('sections keep edition order and drop empty ones; gradients exist for any name', () => {
  const e = { sections: ['World', 'Sport'], stories: [{ section: 'World' }] };
  assert.deepEqual(sectionsOf(e), ['World']);
  assert.match(sectionGradient('Unknown'), /^linear-gradient/);
});
