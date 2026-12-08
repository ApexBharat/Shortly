// Share a story with the phone's share sheet; fall back to copying the link.
// Resolves to 'shared' | 'copied' | 'cancelled' | 'failed'.
export async function shareStory(story, nav = globalThis.navigator) {
  const data = { title: story.title, text: `${story.title}\n\nvia Shortly`, url: story.link };
  if (nav?.share && (!nav.canShare || nav.canShare(data))) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (e) {
      if (e?.name === 'AbortError') return 'cancelled';
      // fall through to copying
    }
  }
  try {
    await nav.clipboard.writeText(`${story.title}\n${story.link}`);
    return 'copied';
  } catch {
    return 'failed';
  }
}
