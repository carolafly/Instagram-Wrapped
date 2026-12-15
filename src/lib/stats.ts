import type { ArchetypeIcon, Interaction, RawData, Ranked, Stats } from './types';
import { computeVibe, themesOf } from './vibe';
import { hourLabel } from './format';

/** A year needs activity in at least this many different months to get a recap. */
export const MIN_MONTHS = 3;

/** For each year, the months (0–11) with any activity of yours. */
export function activeMonths(d: RawData): Map<number, Set<number>> {
  const years = new Map<number, Set<number>>();
  const add = (t: number) => {
    if (t <= 0) return;
    const dt = new Date(t);
    const months = years.get(dt.getFullYear()) ?? new Set<number>();
    months.add(dt.getMonth());
    years.set(dt.getFullYear(), months);
  };
  for (const th of d.threads) for (const m of th.msgs) if (m.me) add(m.t);
  for (const list of [d.likes, d.comments, d.saved]) for (const i of list) add(i.t);
  for (const list of [d.posts, d.stories, d.reels]) for (const t of list) add(t);
  return years;
}

/**
 * Years with enough activity for a recap (at least MIN_MONTHS different months), newest first.
 * When no year qualifies, the one with the most active months, so the app still has something to show.
 */
export function availableYears(d: RawData): number[] {
  const months = activeMonths(d);
  const enough = [...months].filter(([, m]) => m.size >= MIN_MONTHS).map(([y]) => y);
  if (enough.length) return enough.sort((a, b) => b - a);
  const best = [...months].sort((a, b) => b[1].size - a[1].size || b[0] - a[0])[0];
  return best ? [best[0]] : [];
}

/** Last calendar year when it has data; otherwise the most recent year that does. */
export function defaultYear(years: number[], now = new Date()): number {
  const last = now.getFullYear() - 1;
  if (years.includes(last)) return last;
  return years[0] ?? last;
}

function top(counts: Map<string, number>): Ranked | undefined {
  let best: Ranked | undefined;
  for (const [name, count] of counts) if (!best || count > best.count) best = { name, count };
  return best;
}

function topN(counts: Map<string, number>, n: number): Ranked[] {
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([name, count]) => ({ name, count }));
}

function countBy<T>(items: T[], key: (x: T) => string | undefined): Map<string, number> {
  const m = new Map<string, number>();
  for (const x of items) {
    const k = key(x);
    if (k) m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

const EMOJI = /\p{Extended_Pictographic}/gu;
const WORD = /[\p{L}][\p{L}'’]+/gu;

// Common words in the languages we expect most, so favourite words say something.
const STOPWORDS = new Set(
  (
    'the and you that for but not are was this with have what just like its it’s it\'s your yes yeah lol haha hahaha ' +
    'all can get got out now too how when who why she her him his they them then there their our was were will would ' +
    'one about from been did does dont don\'t don’t i\'m i’m im youre you\'re you’re thats that\'s that’s okay haha hahah ' +
    'also some more much very really here need know think going want see say said let let\'s let’s cause because ' +
    'these those this time thing things good well sure right still even only way back over into could should has had ' +
    'make made take come look day today tomorrow yesterday than any other where which while after before again ' +
    'gonna wanna next ' +
    'así ahora aquí algo nada vale bueno buena hace hacer voy vas van está estoy estás ella ellos ellas mucho mucha ' +
    'tan mejor día dia vez ver son era fue has nos les mis tus sus ese esa esos esas ese otro otra luego entonces ' +
    'solo sólo sin sobre tambien hoy mañana ayer creo dice digo dijo cosa cosas tiempo igual siempre nunca ' +
    'que los las del por para con una uno pero como más mas muy esta este esto eso está están ' +
    'sí también todo todos hay jaja jajaja jajajaja porque cuando donde quien ser estar tengo tiene bien ' +
    'und der die das ist nicht ich mit auf den ein eine sie aber auch noch ' +
    'mal dann schon wenn oder war hab habe bin bist wir ihr was wie gut jetzt nur sehr mehr'
  ).split(/\s+/),
);

const isMine = (t: number, year: number) => new Date(t).getFullYear() === year;

export function computeStats(d: RawData, year: number): Stats {
  const inYear = (t: number) => t > 0 && isMine(t, year);
  const yearOf = (list: Interaction[]) => list.filter((i) => inYear(i.t));

  const likes = yearOf(d.likes);
  const comments = yearOf(d.comments);
  const saved = yearOf(d.saved);
  const posts = d.posts.filter(inYear);
  const stories = d.stories.filter(inYear);
  const reels = d.reels.filter(inYear);

  // Messages
  let dmsSent = 0;
  let dmsReceived = 0;
  const people: (Ranked & { sent: number; months: number[] })[] = [];
  const sharesTo = new Map<string, number>();
  const sharesFrom = new Map<string, number>();
  const replyGaps: number[] = [];
  let fastest: { name: string; medianMinutes: number } | undefined;
  const myTexts: string[] = [];
  const activity: number[] = [];

  for (const th of d.threads) {
    let sent = 0;
    let total = 0;
    const perMonth = new Array<number>(12).fill(0);
    const gaps: number[] = [];
    let prev: { t: number; me: boolean } | undefined;
    for (const m of th.msgs) {
      if (!inYear(m.t)) {
        prev = undefined;
        continue;
      }
      total++;
      perMonth[new Date(m.t).getMonth()]++;
      if (m.me) {
        sent++;
        activity.push(m.t);
        if (m.text) myTexts.push(m.text);
        if (m.share) sharesTo.set(th.title, (sharesTo.get(th.title) ?? 0) + 1);
        if (!th.group && prev && !prev.me) {
          const gap = (m.t - prev.t) / 60000;
          if (gap >= 0 && gap < 12 * 60) gaps.push(gap);
        }
      } else if (m.share) {
        sharesFrom.set(th.title, (sharesFrom.get(th.title) ?? 0) + 1);
      }
      prev = m;
    }
    dmsSent += sent;
    dmsReceived += total - sent;
    if (total) people.push({ name: th.title, count: total, sent, months: perMonth });
    replyGaps.push(...gaps);
    const med = median(gaps);
    if (gaps.length >= 15 && med !== null && (!fastest || med < fastest.medianMinutes)) {
      fastest = { name: th.title, medianMinutes: med };
    }
  }
  people.sort((a, b) => b.count - a.count);

  // When are you active: your own messages, likes and comments
  for (const i of likes) activity.push(i.t);
  for (const i of comments) activity.push(i.t);
  const hours = new Array<number>(24).fill(0);
  const weekdays = new Array<number>(7).fill(0);
  const dates = new Map<string, number>();
  for (const t of activity) {
    const dt = new Date(t);
    hours[dt.getHours()]++;
    weekdays[dt.getDay()]++;
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    dates.set(key, (dates.get(key) ?? 0) + 1);
  }
  const peakHour = hours.indexOf(Math.max(...hours));
  const night = [22, 23, 0, 1, 2, 3, 4].reduce((s, h) => s + hours[h], 0);
  const busiest = top(dates);

  // Likes per day of the year, for the calendar
  const likeDays = new Array<number>(Math.round((Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000)).fill(0);
  for (const l of likes) {
    const dt = new Date(l.t);
    const i = Math.round((Date.UTC(year, dt.getMonth(), dt.getDate()) - Date.UTC(year, 0, 1)) / 86400000);
    if (i >= 0 && i < likeDays.length) likeDays[i]++;
  }

  // Words and emoji you typed
  const emoji = new Map<string, number>();
  const words = new Map<string, number>();
  for (const text of [...myTexts, ...comments.map((c) => c.text ?? '')]) {
    for (const e of text.match(EMOJI) ?? []) emoji.set(e, (emoji.get(e) ?? 0) + 1);
    if (/https?:\/\//.test(text)) continue;
    for (const w of text.toLowerCase().match(WORD) ?? []) {
      if (w.length < 3 || STOPWORDS.has(w)) continue;
      words.set(w, (words.get(w) ?? 0) + 1);
    }
  }

  // What you made
  const months = new Array<number>(12).fill(0);
  for (const t of [...posts, ...stories, ...reels]) months[new Date(t).getMonth()]++;
  const madeTotal = posts.length + stories.length + reels.length;

  // Your circle
  const followerNames = new Set(d.followers.map((f) => f.owner).filter(Boolean));
  const mutuals = d.following.filter((f) => f.owner && followerNames.has(f.owner)).length;

  const daysInYear = (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000;
  const now = new Date();
  const daysSoFar =
    year === now.getFullYear() ? Math.max(1, Math.ceil((now.getTime() - new Date(year, 0, 1).getTime()) / 86400000)) : daysInYear;

  const stats: Stats = {
    year,
    username: d.username,
    name: d.name,
    totals: {
      likes: likes.length,
      comments: comments.length,
      dmsSent,
      dmsReceived,
      posts: posts.length,
      stories: stories.length,
      reels: reels.length,
      saved: saved.length,
      sharesSent: [...sharesTo.values()].reduce((a, b) => a + b, 0),
    },
    topPeople: people.slice(0, 5),
    shares: {
      sent: [...sharesTo.values()].reduce((a, b) => a + b, 0),
      topTo: top(sharesTo),
      topFrom: top(sharesFrom),
      exchange: (() => {
        const to = top(sharesTo);
        return to ? { name: to.name, sent: to.count, received: sharesFrom.get(to.name) ?? 0 } : undefined;
      })(),
    },
    reply: { medianMinutes: median(replyGaps), samples: replyGaps.length, fastest },
    clock: {
      hours,
      total: activity.length,
      peakHour,
      nightShare: activity.length ? night / activity.length : 0,
      busiestWeekday: weekdays.indexOf(Math.max(...weekdays)),
      weekdays,
      busiestDate: busiest ? { date: busiest.name, count: busiest.count } : undefined,
    },
    likes: { total: likes.length, top: top(countBy(likes, (l) => l.owner)), perDay: likes.length / daysSoFar, days: likeDays },
    comments: { total: comments.length, top: top(countBy(comments, (c) => c.owner)) },
    words: { emoji: topN(emoji, 5), words: topN(words, 10) },
    made: {
      posts: posts.length,
      stories: stories.length,
      reels: reels.length,
      bestMonth: madeTotal ? months.indexOf(Math.max(...months)) : null,
      months,
    },
    saved: { total: saved.length, top: top(countBy(saved, (s) => s.owner)) },
    circle: {
      newFollowers: d.followers.filter((f) => inYear(f.t)).length,
      newFollowing: d.following.filter((f) => inYear(f.t)).length,
      followers: d.followers.length,
      following: d.following.length,
      mutuals,
    },
    storyBinge: storyBinge(yearOf(d.storyLikes), yearOf(d.storiesViewed)),
    soundtrack: {
      total: d.music.filter((m) => inYear(m.t)).length,
      songs: d.music
        .filter((m) => inYear(m.t))
        .sort((a, b) => b.t - a.t)
        .slice(0, 5)
        .map(({ title, artist }) => ({ title, artist })),
    },
    reposts: repostStats(yearOf(d.reposts)),
    ads: { advertisers: d.advertisers },
    vibe: computeVibe(d),
    archetype: { name: '', blurb: '', tags: [], icon: 'wave', why: [] },
  };
  stats.archetype = archetype(stats);
  return stats;
}

function storyBinge(likes: Interaction[], views: Interaction[]): Stats['storyBinge'] {
  const days = views.length ? new Set(views.map((v) => new Date(v.t).toDateString())).size : 0;
  return {
    likes: likes.length,
    top: topN(countBy(likes, (l) => l.owner), 3),
    viewed: views.length,
    topViewed: top(countBy(views, (v) => v.owner)),
    viewDays: days,
  };
}

function repostStats(reposts: Interaction[]): Stats['reposts'] {
  const themes = new Map<string, number>();
  for (const r of reposts) for (const t of themesOf(r.text ?? '')) themes.set(t, (themes.get(t) ?? 0) + 1);
  const theme = top(themes);
  return {
    total: reposts.length,
    top: top(countBy(reposts, (r) => r.owner)),
    // Only name a theme when it covers a fair share of what you reposted.
    theme: theme && theme.count >= Math.max(2, reposts.length * 0.2) ? theme.name : undefined,
  };
}

/** A playful persona. Each candidate scores how far past its threshold you are. */
export function archetype(s: Stats): Stats['archetype'] {
  const t = s.totals;
  const made = t.posts + t.reels;
  const top1 = s.topPeople[0];
  // Lines that can back up any persona: "because" evidence, most telling first.
  const line = (value: number | string, label: string) => ({ value: typeof value === 'number' ? fmt(value) : value, label });
  const night = s.clock.total ? line(`${Math.round(s.clock.nightShare * 100)}%`, 'of your activity was after 10 pm') : null;
  const peak = s.clock.total ? line(hourLabel(s.clock.peakHour), 'was your busiest hour') : null;
  const candidates: { name: string; score: number; blurb: string; icon: ArchetypeIcon; why: ({ value: string; label: string } | null)[] }[] = [
    {
      name: 'The Group-chat CEO',
      score: t.dmsSent / 3000 + (made < 30 ? 0.3 : 0),
      blurb: 'You post rarely but you run the DMs.',
      icon: 'chat',
      why: [line(t.dmsSent, 'messages sent'), top1 ? line(top1.count, `messages with ${top1.name}`) : null, line(made, 'posts and reels, total')],
    },
    {
      name: 'The Reel Dealer',
      score: t.sharesSent / 250,
      blurb: "Your friends' feeds are mostly you.",
      icon: 'play',
      why: [line(t.sharesSent, 'posts and reels forwarded'), s.shares.topTo ? line(s.shares.topTo.count, `to ${s.shares.topTo.name}`) : null, line(t.dmsSent, 'messages sent')],
    },
    {
      name: 'The Silent Scroller',
      score: t.likes / 5000 + (made + t.stories < 20 ? 0.3 : 0),
      blurb: 'You see everything and say nothing.',
      icon: 'eye',
      why: [line(t.likes, 'likes given'), line(made + t.stories, 'things you posted'), line(t.comments, 'comments')],
    },
    {
      name: 'The Storyteller',
      score: t.stories / 150,
      blurb: 'Your followers know what you had for lunch.',
      icon: 'story',
      why: [line(t.stories, 'stories posted'), line(made, 'posts and reels'), peak],
    },
    {
      name: 'The Curator',
      score: t.saved / 250,
      blurb: 'Later is a big day for you.',
      icon: 'bookmark',
      why: [line(t.saved, 'posts saved for later'), s.saved.top ? line(s.saved.top.count, `from @${s.saved.top.name}`) : null, line(t.likes, 'likes given')],
    },
    {
      name: 'The Hype Machine',
      score: t.comments / 300,
      blurb: 'Every comment section is better with you in it.',
      icon: 'flame',
      why: [line(t.comments, 'comments left'), s.comments.top ? line(s.comments.top.count, `on @${s.comments.top.name}`) : null, line(t.likes, 'likes given')],
    },
    {
      name: 'The Main Character',
      score: made / 40,
      blurb: 'The grid is your stage.',
      icon: 'star',
      why: [line(made, 'posts and reels'), line(t.stories, 'stories'), peak],
    },
  ];
  let best = candidates.sort((a, b) => b.score - a.score)[0];
  if (best.score < 0.25) {
    best = {
      name: 'The Casual Cruiser',
      score: 0,
      blurb: 'In, out, no drama. Instagram is a hobby, not a lifestyle.',
      icon: 'wave',
      why: [line(t.likes, 'likes given'), line(t.dmsSent, 'messages sent'), peak],
    };
  }

  const tags: string[] = [];
  if (s.clock.nightShare > 0.3) tags.push('Night owl');
  else if (s.clock.peakHour >= 5 && s.clock.peakHour <= 9) tags.push('Early bird');
  if (s.reply.medianMinutes !== null && s.reply.samples >= 20 && s.reply.medianMinutes < 5) tags.push('Speed replier');
  if (t.sharesSent > 100 && best.name !== 'The Reel Dealer') tags.push('Reel dealer');
  if (t.likes > 3000 && best.name !== 'The Silent Scroller') tags.push('Double-tapper');
  if (t.stories > 100 && best.name !== 'The Storyteller') tags.push('Story regular');
  if (t.dmsSent > 2000 && best.name !== 'The Group-chat CEO') tags.push('Chatterbox');

  // Three reasons; a night-owl line replaces the weakest one when it's true.
  let why = best.why.filter((w): w is { value: string; label: string } => w !== null);
  if (night && s.clock.nightShare > 0.3 && why.length >= 3) why = [why[0], why[1], night];
  return { name: best.name, blurb: best.blurb, tags: tags.slice(0, 3), icon: best.icon, why: why.slice(0, 3) };
}

export function fmt(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}
