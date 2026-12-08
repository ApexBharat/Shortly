const SAVED = 'brief:edition';

// VITE_API_URL points at the Worker, e.g.
// https://daily-brief.<you>.workers.dev/api/latest. Without it the app
// asks its own origin (a Worker route or the dev server's sample).
export const API_URL = import.meta.env.VITE_API_URL || `${import.meta.env.BASE_URL}api/latest`;

function valid(e) {
  return e && Array.isArray(e.stories) && e.stories.length > 0;
}

export function savedEdition() {
  try {
    const e = JSON.parse(localStorage.getItem(SAVED));
    return valid(e) ? e : null;
  } catch {
    return null;
  }
}

// Returns { edition, status } where status is 'ok', 'saved' (network
// failed, showing the copy on this device), 'empty' (no edition yet) or
// 'error'.
export async function loadEdition(fetchImpl = fetch) {
  try {
    const res = await fetchImpl(API_URL, { headers: { accept: 'application/json' } });
    if (res.status === 404) return { edition: savedEdition(), status: savedEdition() ? 'saved' : 'empty' };
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const edition = await res.json();
    if (!valid(edition)) throw new Error('bad edition');
    try {
      localStorage.setItem(SAVED, JSON.stringify(edition));
    } catch {
      /* storage full or blocked: fine */
    }
    return { edition, status: 'ok' };
  } catch {
    const saved = savedEdition();
    return { edition: saved, status: saved ? 'saved' : 'error' };
  }
}
