import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GAP, MAX_DEPTH, PEEK, cardTransform, dragOutcome } from './stack.js';

const DURATION = 320;
const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// A stack of cards: swipe left for the next one, right to go back.
// Also arrow keys / j k, and the mouse wheel or trackpad on desktop. A tap calls onTap(index).
export default function CardStack({ count, index, onIndexChange, renderCard, keyFor, onTap, label }) {
  const stageRef = useRef(null);
  const [width, setWidth] = useState(0);
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const dxRef = useRef(0);
  const drag = useRef(null);
  const busy = useRef(false);
  const wheel = useRef({ sum: 0, last: 0 });

  // Card width: the stage minus room for the peeking cards on the right.
  useLayoutEffect(() => {
    const el = stageRef.current;
    const measure = () => setWidth(Math.max(0, el.clientWidth - PEEK * MAX_DEPTH));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const setOffset = (v) => {
    dxRef.current = v;
    setDx(v);
  };

  // Animate to `target`, then run `then` (which moves the index). Positions line up exactly
  // before and after the index changes, so the hand-over is invisible.
  const settle = useCallback((target, then) => {
    busy.current = true;
    setDragging(false);
    setOffset(target);
    setTimeout(() => {
      then?.();
      setOffset(0);
      busy.current = false;
    }, reducedMotion() ? 0 : DURATION);
  }, []);

  const go = useCallback((dir) => {
    if (busy.current || !width) return;
    if (dir > 0 && index < count - 1) settle(-(width + GAP), () => onIndexChange(index + 1));
    else if (dir < 0 && index > 0) settle(width + GAP, () => onIndexChange(index - 1));
    else settle(dir > 0 ? -24 : 24, () => {}); // small bounce at either end
  }, [count, index, onIndexChange, settle, width]);

  // Keyboard
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return;
      if (['ArrowRight', 'ArrowDown', 'j', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(1); }
      if (['ArrowLeft', 'ArrowUp', 'k', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  // Mouse wheel / trackpad: one card per gesture.
  const onWheel = (e) => {
    const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    const w = wheel.current;
    const now = performance.now();
    if (now - w.last < 450) return;
    w.sum += d;
    if (Math.abs(w.sum) > 50) {
      go(Math.sign(w.sum));
      w.sum = 0;
      w.last = now;
    }
  };

  const onPointerDown = (e) => {
    if (busy.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId, axis: null };
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const mx = e.clientX - d.x;
    const my = e.clientY - d.y;
    if (!d.axis && Math.hypot(mx, my) > 6) {
      d.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y';
      if (d.axis === 'x') {
        stageRef.current.setPointerCapture?.(e.pointerId);
        setDragging(true);
      }
    }
    if (d.axis !== 'x') return;
    const atEdge = (mx > 0 && index === 0) || (mx < 0 && index >= count - 1);
    setOffset(atEdge ? mx * 0.3 : mx);
  };

  const onPointerUp = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    drag.current = null;
    const ms = performance.now() - d.t;
    if (d.axis !== 'x') {
      const moved = Math.hypot(e.clientX - d.x, e.clientY - d.y);
      if (!d.axis && moved <= 6 && ms < 600 && !e.target.closest('button, a')) onTap?.(index);
      return;
    }
    const outcome = dragOutcome(dxRef.current, ms, width, { canPrev: index > 0, canNext: index < count - 1 });
    if (outcome === 1) settle(-(width + GAP), () => onIndexChange(index + 1));
    else if (outcome === -1) settle(width + GAP, () => onIndexChange(index - 1));
    else settle(0);
  };

  const onPointerCancel = () => {
    if (!drag.current) return;
    drag.current = null;
    settle(0);
  };

  const slots = [];
  for (let k = -1; k <= MAX_DEPTH; k++) {
    const i = index + k;
    if (i < 0 || i >= count) continue;
    const t = cardTransform(k, dx, width);
    if (t.opacity <= 0) continue;
    slots.push(
      <div
        key={keyFor(i)}
        className="slot"
        aria-hidden={k !== 0}
        inert={k !== 0 ? true : undefined}
        style={{
          width: width || '100%',
          transform: `translate3d(${t.x}px,0,0) scale(${t.scale})`,
          opacity: t.opacity,
          zIndex: t.z,
        }}
      >
        {renderCard(i)}
      </div>,
    );
  }

  return (
    <div
      ref={stageRef}
      className={`stage${dragging ? ' dragging' : ''}`}
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerCancel}
      onWheel={onWheel}
    >
      {slots}
      <p className="visually-hidden" aria-live="polite">
        {count ? `Story ${index + 1} of ${count}` : ''}
      </p>
    </div>
  );
}
