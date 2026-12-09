const SAVED = 'brief:edition';

// The published edition on the repository's brief-data branch. In
// `npm run dev` the dev server serves a sample at /api/latest instead.
// VITE_API_URL overrides both.
export const EDITION_URL = 'https://raw.githubusercontent.com/ApexBharat/shortly/brief-data/edition.json';
export const API_URL = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? '/api/latest' : EDITION_URL);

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
    const res = await fetchImpl(API_URL, { cache: 'no-cache' });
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
