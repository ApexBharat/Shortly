import { useEffect, useRef } from 'react';

// Horizontal, scrollable chip row. Only categories with stories are listed.
export default function CategoryBar({ options, value, onChange }) {
  const barRef = useRef(null);

  // Keep the selected chip in view (e.g. a remembered filter at the far end).
  useEffect(() => {
    barRef.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [value]);

  return (
    <nav className="catbar" aria-label="Filter by category" ref={barRef}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          className={`catchip cat-${o.key}`}
          aria-pressed={o.key === value}
          onClick={() => onChange(o.key)}
        >
          {o.label}
          <span className="catcount">{o.count}</span>
        </button>
      ))}
    </nav>
  );
}
