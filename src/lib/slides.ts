import type { PaletteName } from './palettes';
import type { Stats } from './types';

export type SlideId =
  | 'intro'
  | 'numbers'
  | 'person'
  | 'inner'
  | 'shares'
  | 'reply'
  | 'clock'
  | 'likes'
  | 'storyCrush'
  | 'comments'
  | 'words'
  | 'made'
  | 'reposts'
  | 'saved'
  | 'soundtrack'
  | 'circle'
  | 'vibe'
  | 'ads'
  | 'archetype'
  | 'share';

export interface Slide {
  id: SlideId;
  palette: PaletteName;
  label: string;
}

/** The story, in order. A slide is left out when the export has nothing for it. */
export function buildSlides(s: Stats): Slide[] {
  const t = s.totals;
  const all: (Slide & { show: boolean })[] = [
    { id: 'intro', palette: 'lime', label: 'Intro', show: true },
    { id: 'numbers', palette: 'pink', label: 'Your year in numbers', show: true },
    { id: 'person', palette: 'orange', label: 'Your #1 person', show: s.topPeople.length > 0 },
    { id: 'inner', palette: 'lavender', label: 'Your inner circle', show: s.topPeople.length > 1 },
    { id: 'shares', palette: 'cyan', label: 'Reels you sent', show: s.shares.sent > 0 },
    { id: 'reply', palette: 'mint', label: 'Reply speed', show: s.reply.medianMinutes !== null && s.reply.samples >= 10 },
    { id: 'clock', palette: 'lavender', label: 'When you’re on', show: s.clock.total > 0 },
    { id: 'likes', palette: 'lime', label: 'Likes', show: t.likes > 0 },
    { id: 'storyCrush', palette: 'cyan', label: 'Story crush', show: (s.storyCrush.top[0]?.count ?? 0) >= 3 || s.storyCrush.viewed >= 20 },
    { id: 'comments', palette: 'pink', label: 'Comments', show: t.comments > 0 },
    { id: 'words', palette: 'orange', label: 'Your words', show: s.words.emoji.length + s.words.words.length > 0 },
    { id: 'made', palette: 'cyan', label: 'What you shared', show: t.posts + t.stories + t.reels > 0 },
    { id: 'reposts', palette: 'lavender', label: 'Reposts', show: s.reposts.total > 0 },
    { id: 'saved', palette: 'mint', label: 'Saved', show: t.saved > 0 },
    { id: 'soundtrack', palette: 'orange', label: 'Your soundtrack', show: s.soundtrack.total > 0 },
    { id: 'circle', palette: 'pink', label: 'Your circle', show: s.circle.followers + s.circle.following > 0 },
    { id: 'vibe', palette: 'lavender', label: 'Your vibe', show: s.vibe.themes.length + s.vibe.notVibe.length > 0 },
    { id: 'ads', palette: 'orange', label: 'What advertisers know', show: s.ads.advertisers > 0 },
    { id: 'archetype', palette: 'lime', label: 'Your personality', show: true },
    { id: 'share', palette: 'lime', label: 'Share', show: true },
  ];
  return all.filter((x) => x.show).map(({ show: _show, ...slide }) => slide);
}
