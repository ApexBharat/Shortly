import { useEffect } from 'react';

// Bottom status message. Disappears on its own; tap to dismiss early.
// `message` is { id, text, tone } — a new id restarts the timer.
export default function Snackbar({ message, onDone, duration = 4000 }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, duration);
    return () => clearTimeout(t);
  }, [message, onDone, duration]);

  return (
    <div className="snackbar-slot" aria-live="polite" role="status">
      {message && (
        <button
          type="button"
          key={message.id}
          className={`snackbar ${message.tone || ''}`}
          onClick={onDone}
        >
          {message.text}
        </button>
      )}
    </div>
  );
}
