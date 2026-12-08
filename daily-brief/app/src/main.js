import '@fontsource-variable/source-serif-4/opsz.css';
import '@fontsource-variable/source-serif-4/opsz-italic.css';
import './styles.css';
import { loadEdition, savedEdition } from './data.js';
import { h, icon, ICONS } from './dom.js';
import { homeView, readerView } from './views.js';

const app = document.getElementById('app');
const progress = document.getElementById('progress');
const state = { edition: savedEdition(), status: 'loading', filter: sessionStorage.getItem('brief:filter'), homeScroll: 0 };
let cleanup = () => {};

function toggleTheme() {
  const root = document.documentElement;
  const dark = root.dataset.theme === 'dark' || (!root.dataset.theme && matchMedia('(prefers-color-scheme: dark)').matches);
  root.dataset.theme = dark ? 'light' : 'dark';
  try {
    localStorage.setItem('brief:theme', root.dataset.theme);
  } catch {}
  render();
}

function route() {
  const m = location.hash.match(/^#\/story\/(.+)$/);
  return m ? { name: 'story', id: decodeURIComponent(m[1]) } : { name: 'home' };
}

function renderHome() {
  document.title = 'Daily Brief';
  app.replaceChildren(
    homeView({
      edition: state.edition,
      status: state.status,
      filter: state.filter,
      onTheme: toggleTheme,
      onFilter: (f) => {
        state.filter = f;
        sessionStorage.setItem('brief:filter', f || '');
        renderHome();
      },
    }),
  );
}

function renderStory(id) {
  const story = state.edition?.stories.find((s) => s.id === id);
  if (!story) {
    // A shared or bookmarked link: wait for the edition before giving up.
    if (state.status === 'loading') app.replaceChildren(h('div', { class: 'loading', 'aria-busy': 'true' }));
    else location.replace('#/');
    return;
  }
  document.title = `${story.title} · Daily Brief`;
  const bar = h('header', { class: 'readbar' }, h('a', { class: 'icon-btn', href: '#/', 'aria-label': 'Back to stories' }, icon(ICONS.back)), h('span', { class: 'readbar-brand' }, 'Daily Brief'));
  const article = readerView(story);
  app.replaceChildren(bar, article);
  window.scrollTo(0, 0);

  // Header hides while reading down, returns when scrolling up.
  // A thin bar at the top shows how far through the story you are.
  let lastY = window.scrollY;
  let frame = 0;
  const onScroll = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      const y = window.scrollY;
      if (y > lastY + 4 && y > 80) bar.classList.add('hidden');
      else if (y < lastY - 4 || y <= 80) bar.classList.remove('hidden');
      lastY = y;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 1})`;
    });
  };
  const onKey = (e) => e.key === 'Escape' && article.closeGloss();
  window.addEventListener('scroll', onScroll, { passive: true });
  document.addEventListener('keydown', onKey);
  progress.classList.add('on');
  onScroll();
  cleanup = () => {
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('keydown', onKey);
    progress.classList.remove('on');
    progress.style.transform = 'scaleX(0)';
  };
}

function render() {
  const r = route();
  const wasHome = !app.querySelector('.reader');
  if (wasHome && app.firstChild) state.homeScroll = window.scrollY;
  cleanup();
  cleanup = () => {};
  if (r.name === 'story') renderStory(r.id);
  else {
    renderHome();
    if (!wasHome) window.scrollTo(0, state.homeScroll);
  }
}

window.addEventListener('hashchange', render);
window.addEventListener('online', refresh);
window.addEventListener('offline', () => route().name === 'home' && renderHome());
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && Date.now() - lastFetch > 15 * 60e3) refresh();
});

let lastFetch = 0;
async function refresh() {
  lastFetch = Date.now();
  const { edition, status } = await loadEdition();
  const wasLoading = state.status === 'loading';
  const changed = edition?.edition !== state.edition?.edition || status !== state.status;
  state.edition = edition;
  state.status = status;
  if (!changed) return warm(status, edition);
  const r = route();
  // Re-render the list; in the reader, only if the open story was waiting
  // for the edition or is no longer in it (never mid-read otherwise).
  if (r.name === 'home') renderHome();
  else if (wasLoading && !app.querySelector('.reader')) render();
  else if (!edition?.stories.some((s) => s.id === r.id)) render();
  warm(status, edition);
}

function warm(status, edition) {
  if (status === 'ok' && navigator.serviceWorker?.controller) warmPhotos(edition);
}

// Fetch card thumbnails once so the list has pictures offline too.
function warmPhotos(edition) {
  const urls = edition.stories.map((s) => s.image?.thumb).filter(Boolean);
  for (const url of urls) fetch(url, { mode: 'no-cors' }).catch(() => {});
}

render();
refresh();
