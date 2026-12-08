const UTM = 'utm_source=daily_brief&utm_medium=referral';

function withUtm(url) {
  return url ? `${url}${url.includes('?') ? '&' : '?'}${UTM}` : `https://unsplash.com/?${UTM}`;
}

// One landscape photo from Unsplash for a story. Returns { photo, limited }:
// limited is true when the hourly quota ran out, so the rest of the run
// skips photo searches and those stories use the gradient fallback.
export async function findPhoto(keyword, { env, fetchImpl }) {
  if (!env.UNSPLASH_ACCESS_KEY || !keyword) return { photo: null, limited: false };
  const headers = { authorization: `Client-ID ${env.UNSPLASH_ACCESS_KEY}`, 'accept-version': 'v1' };
  const q = new URLSearchParams({ query: keyword, orientation: 'landscape', per_page: '1', content_filter: 'high' });
  let res;
  try {
    res = await fetchImpl(`https://api.unsplash.com/search/photos?${q}`, { headers });
  } catch {
    return { photo: null, limited: false };
  }
  const remaining = Number(res.headers.get('x-ratelimit-remaining'));
  const limited = res.status === 403 || res.status === 429 || (Number.isFinite(remaining) && remaining <= 1);
  if (!res.ok) return { photo: null, limited };
  const data = await res.json();
  const p = data.results?.[0];
  if (!p?.urls?.regular) return { photo: null, limited };
  // Unsplash asks apps to report a download when a photo is used.
  if (p.links?.download_location) {
    try {
      await fetchImpl(p.links.download_location, { headers });
    } catch {
      /* not fatal */
    }
  }
  return {
    limited,
    photo: {
      url: p.urls.regular,
      thumb: p.urls.small || p.urls.regular,
      color: p.color || null,
      alt: p.alt_description || '',
      credit: { name: p.user?.name || 'Unsplash photographer', link: withUtm(p.user?.links?.html) },
      unsplash: withUtm('https://unsplash.com/'),
    },
  };
}
