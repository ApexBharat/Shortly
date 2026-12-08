// Geometry of the card stack, kept free of React so it can be unit tested.
//
// Cards are placed by their offset k from the current card: k = -1 is the previous card
// (waiting off-screen to the left), k = 0 the current card, k = 1, 2, ... the cards behind it,
// each a little smaller and peeking out on the right. `dx` is how far the finger has dragged:
// negative pulls the current card away to the left (towards the next story), positive pulls
// the previous card back in from the left.

export const PEEK = 12;        // px of each card behind that shows on the right
export const SCALE_STEP = 0.06; // each card behind is 6% smaller
export const GAP = 24;         // space between the current card and the previous one off-screen
export const MAX_DEPTH = 3;     // cards further back than this are hidden

export function cardTransform(k, dx, width) {
  const toNext = dx < 0 ? Math.min(1, -dx / width) : 0;
  const toPrev = dx > 0 ? Math.min(1, dx / (width + GAP)) : 0;

  if (k < 0) {
    return { x: -(width + GAP) + Math.max(0, dx), scale: 1, opacity: 1, z: 100 };
  }
  if (k === 0 && dx <= 0) {
    return { x: dx, scale: 1, opacity: 1, z: 90 };
  }
  const depth = k - toNext + toPrev;
  const scale = 1 - depth * SCALE_STEP;
  // Shift right by the peek plus what scaling took off the right edge, so `PEEK` px show.
  const x = depth * (PEEK + (width * SCALE_STEP) / 2);
  const opacity = depth <= MAX_DEPTH - 1 ? 1 : Math.max(0, MAX_DEPTH - depth);
  return { x, scale, opacity, z: 90 - k };
}

// Where to finish a drag: -1 back to previous, 1 on to next, 0 snap back.
export function dragOutcome(dx, ms, width, { canPrev, canNext }) {
  const velocity = dx / Math.max(ms, 1); // px per ms
  if (canNext && (dx < -width * 0.22 || (velocity < -0.45 && dx < -20))) return 1;
  if (canPrev && (dx > width * 0.22 || (velocity > 0.45 && dx > 20))) return -1;
  return 0;
}
