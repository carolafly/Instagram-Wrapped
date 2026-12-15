import { describe, expect, it } from 'vitest';
import { fixText, parseExportJson, toMetaEncoding } from './parse/encoding';
import { classify, extract } from './parse/extract';
import { openExport, type ExportFile } from './parse/source';
import { buildSampleExport } from './sample';
import { availableYears, computeStats, defaultYear } from './stats';
import { buildSlides } from './slides';
import { computeVibe, themesOf } from './vibe';
import type { RawData } from './types';

const asFiles = (obj: Record<string, unknown>): ExportFile[] =>
  Object.entries(obj).map(([path, json]) => ({ path: path.toLowerCase(), read: async () => JSON.stringify(json) }));

describe('encoding', () => {
  it("repairs Meta's double-encoded text", () => {
    expect(fixText(toMetaEncoding('Sofía 😂 café'))).toBe('Sofía 😂 café');
    expect(parseExportJson('{"a":"caf\\u00c3\\u00a9"}')).toEqual({ a: 'café' });
  });
  it('leaves correct text alone', () => {
    expect(fixText('plain')).toBe('plain');
    expect(fixText('café')).toBe('café'); // é alone is not valid UTF-8 bytes
    expect(fixText('😂')).toBe('😂');
  });
});

describe('shared-collection notices', () => {
  it('are dropped from messages entirely, but real messages about collections stay', async () => {
    const msg = (content: string, i: number) => ({ sender_name: 'Sam Sample', timestamp_ms: 1750000000000 + i, content });
    const data = await extract(
      asFiles({
        'your_instagram_activity/messages/inbox/alex_1/message_1.json': {
          participants: [{ name: 'Alex' }, { name: 'Sam Sample' }],
          title: 'Alex',
          messages: [
            msg('You added to a collection: Feeding the Chilly', 1),
            msg('Alex added to a collection: Recipes', 2),
            msg('You created a collection: Wedding ideas', 3),
            msg('Añadiste a una colección: Viajes', 4),
            msg('my record collection is out of control', 5),
          ],
        },
      }),
    );
    expect(data.threads[0].msgs.map((m) => m.text)).toEqual(['my record collection is out of control']);
  });
});

describe('classify', () => {
  it('finds files by name wherever Meta put them', () => {
    expect(classify('your_instagram_activity/likes/liked_posts.json')).toBe('likes');
    expect(classify('likes/liked_posts.json')).toBe('likes');
    expect(classify('your_instagram_activity/messages/inbox/sofia_123/message_2.json')).toBe('message');
    expect(classify('your_instagram_activity/content/posts_1.json')).toBe('posts');
    expect(classify('ads_information/ads_and_topics/posts_viewed.json')).toBeNull();
    expect(classify('connections/followers_and_following/followers_1.json')).toBe('followers');
    expect(classify('your_instagram_activity/subscriptions/reels.json')).toBeNull();
    expect(classify('your_instagram_activity/story_interactions/story_likes.json')).toBe('storyLikes');
    expect(classify('your_instagram_activity/saved/saved_music.json')).toBe('music');
  });
});

describe('extract', () => {
  it('reads the newer label_values shape', async () => {
    const data = await extract(
      asFiles({
        'your_instagram_activity/likes/liked_posts.json': [
          {
            timestamp: 1750000000,
            media: [],
            label_values: [
              { label: 'URL', value: 'https://www.instagram.com/p/x/' },
              { label: 'Owner', dict: [{ dict: [{ label: 'Username', value: 'some.creator' }] }] },
            ],
            fbid: '1',
          },
        ],
      }),
    );
    expect(data.likes).toEqual([{ t: 1750000000000, owner: 'some.creator' }]);
  });

  it('counts advertisers in the newer label_values shape, once each', async () => {
    const data = await extract(
      asFiles({
        'ads_information/instagram_ads_and_businesses/advertisers_using_your_activity_or_information.json': {
          media: [],
          label_values: [
            { label: 'Advertisers that have uploaded an audience list…', vec: [] },
            {
              label: 'Advertisers who have uploaded an audience list that was matched…',
              vec: [{ value: 'Brand A' }, { value: 'Brand B' }, { value: 'Brand C' }],
            },
            { label: 'Advertisers whose store you visited', vec: [{ value: 'brand a' }] },
          ],
        },
      }),
    );
    expect(data.advertisers).toBe(3);
  });

  it('reads the whole sample export', async () => {
    const data = await extract(asFiles(buildSampleExport(new Date(2026, 11, 10))));
    expect(data.username).toBe('sam.sample');
    expect(data.name).toBe('Sam Sample');
    expect(data.threads.length).toBe(12);
    expect(data.threads.find((t) => t.title === 'Sofía Martínez')).toBeTruthy();
    expect(data.threads.find((t) => t.title === 'Weekend crew 🌊')?.group).toBe(true);
    expect(data.threads.every((t) => t.msgs.some((m) => m.me) && t.msgs.some((m) => !m.me))).toBe(true);
    expect(data.likes.length).toBeGreaterThan(10000);
    expect(data.found).toContain('advertisers');
    expect(data.collections).toContainEqual({ name: 'Recetas 🍰', items: 42 });
    expect(data.searches).toContain('sourdough recipe');
    expect(data.seeMore).toHaveLength(90);
    expect(data.seeLess).toContain('Alcohol');
  });
});

describe('zip exports', () => {
  it('reads JSON straight out of a zip, including split exports', async () => {
    const { BlobWriter, TextReader, ZipWriter } = await import('@zip.js/zip.js/index-native.js');
    const sample = buildSampleExport(new Date(2026, 11, 10));
    const paths = Object.keys(sample);
    const makeZip = async (subset: string[]) => {
      const writer = new ZipWriter(new BlobWriter('application/zip'), { useWebWorkers: false });
      for (const p of subset) await writer.add(`instagram-sam.sample-2026/${p}`, new TextReader(JSON.stringify(sample[p])));
      await writer.add('instagram-sam.sample-2026/media/posts/photo.jpg', new TextReader('not really a photo'));
      return new File([await writer.close()], 'part.zip');
    };
    const half = Math.floor(paths.length / 2);
    const zips = [await makeZip(paths.slice(0, half)), await makeZip(paths.slice(half))];

    const opened = await openExport({ kind: 'zip', files: zips });
    expect(opened.files.every((f) => f.path.endsWith('.json'))).toBe(true);
    const data = await extract(opened.files);
    await opened.close();
    expect(data.threads.length).toBe(12);
    expect(data.likes.length).toBeGreaterThan(10000);
    expect(data.username).toBe('sam.sample');
  });

  it('explains when the file is not a zip', async () => {
    await expect(openExport({ kind: 'zip', files: [new File(['hello'], 'notes.zip')] })).rejects.toThrow(/doesn't look like a zip/);
  });
});

describe('stats', () => {
  it('computes a full recap for the default year', async () => {
    const now = new Date(2026, 11, 10);
    const data = await extract(asFiles(buildSampleExport(now)));
    const years = availableYears(data);
    expect(years).toEqual([2026, 2025, 2024]);
    expect(defaultYear(years, now)).toBe(2025);

    const s = computeStats(data, 2025);
    expect(s.topPeople[0].name).toBe('Sofía Martínez');
    expect(s.topPeople).toHaveLength(5);
    expect(s.totals.likes).toBe(8200);
    expect(s.likes.top?.name).toBe('daily.dough.bakery');
    expect(s.clock.hours.reduce((a, b) => a + b, 0)).toBe(s.clock.total);
    expect(s.clock.peakHour).toBeGreaterThanOrEqual(18);
    expect(s.reply.medianMinutes).not.toBeNull();
    expect(s.reply.fastest?.name).toBe('Priya Nair');
    expect(s.shares.sent).toBeGreaterThan(0);
    expect(s.words.emoji.length).toBeGreaterThan(0);
    expect(s.made.bestMonth).not.toBeNull();
    expect(s.circle.mutuals).toBe(410);
    // Counts behind the charts add up to their totals.
    expect(s.topPeople[0].months.reduce((a, b) => a + b, 0)).toBe(s.topPeople[0].count);
    expect(s.clock.weekdays.reduce((a, b) => a + b, 0)).toBe(s.clock.total);
    expect(s.likes.days).toHaveLength(365);
    expect(s.likes.days.reduce((a, b) => a + b, 0)).toBe(s.totals.likes);
    expect(s.shares.exchange?.name).toBe(s.shares.topTo?.name);
    expect(s.words.words.length).toBeGreaterThan(5);
    expect(s.archetype.why).toHaveLength(3);
    expect(buildSlides(s).map((x) => x.id)).not.toContain('comments');
    expect(s.archetype.name).toMatch(/^The /);
    expect(s.vibe.themes[0]).toEqual({ name: 'Food', from: ['saved', 'searches', 'reels'] });
    expect(s.vibe.themes.map((t) => t.name)).toEqual(expect.arrayContaining(['Travel', 'Pets & animals']));
    expect(s.vibe.notVibe).toEqual(expect.arrayContaining(['Sports', 'Alcohol']));
    expect(s.storyBinge.top[0].name).toBe('sofia.mtz');
    expect(s.storyBinge.likes).toBe(640);
    expect(s.storyBinge.viewed).toBe(0); // views cover only the last month of the export, in the current year
    expect(s.soundtrack.total).toBe(6);
    expect(s.soundtrack.songs).toHaveLength(5);
    expect(s.reposts.total).toBe(24);
    expect(s.reposts.top?.name).toBe('daily.dough.bakery');
    expect(buildSlides(s).map((x) => x.id)).toEqual(expect.arrayContaining(['storyBinge', 'soundtrack', 'saved']));
    const ids = buildSlides(s).map((x) => x.id);
    expect(ids.indexOf('vibe')).toBeGreaterThan(ids.indexOf('circle'));
    expect(ids.indexOf('vibe')).toBeLessThan(ids.indexOf('ads'));
  });
});

describe('vibe', () => {
  const empty = (): RawData => ({
    threads: [], likes: [], comments: [], saved: [], posts: [], stories: [], reels: [],
    followers: [], following: [], adTopics: [], advertisers: 0,
    collections: [], searches: [], seeMore: [], seeLess: [], found: [],
    storyLikes: [], storiesViewed: [], music: [], reposts: [],
  });

  it('matches themes across languages, ignoring accents', () => {
    expect([...themesOf('Recetas fáciles de cocina')]).toEqual(['Food']);
    expect([...themesOf('Katzen und Hunde')]).toEqual(['Pets & animals']);
    expect([...themesOf('Viaje a la playa #travel')]).toEqual(['Travel']);
  });

  it('avoids the known false friends', () => {
    expect(themesOf('Mis historias favoritas').size).toBe(0);
    expect(themesOf('Skincare essentials')).toEqual(new Set(['Beauty']));
    expect(themesOf('carrot cake')).toEqual(new Set(['Food']));
  });

  it('ranks a theme found in several places above a bigger one found in one', () => {
    const d = empty();
    d.collections = [{ name: 'Outfits', items: 80 }, { name: 'Recipes', items: 5 }];
    d.searches = ['pasta recipe'];
    d.seeMore = ['dinner idea', 'streetwear haul'];
    const v = computeVibe(d);
    expect(v.themes[0]).toEqual({ name: 'Food', from: ['saved', 'searches', 'reels'] });
  });

  it('falls back to Instagram topics, then own collection names', () => {
    const d = empty();
    d.adTopics = ['Baking'];
    expect(computeVibe(d).themes).toEqual([{ name: 'Baking', from: ['instagram'] }]);
    const e = empty();
    e.collections = [{ name: 'Inspo', items: 3 }];
    expect(computeVibe(e).themes).toEqual([{ name: 'Inspo', from: ['saved'] }]);
  });

  it('never shows raw captions as not-your-vibe', () => {
    const d = empty();
    d.seeLess = ['some long caption about nothing in particular at all, really', 'Gambling'];
    expect(computeVibe(d).notVibe).toEqual(['Gambling']);
  });
});

describe('vibe places and not-your-vibe', () => {
  const empty = (): RawData => ({
    threads: [], likes: [], comments: [], saved: [], posts: [], stories: [], reels: [],
    followers: [], following: [], adTopics: [], advertisers: 0,
    collections: [], searches: [], seeMore: [], seeLess: [], found: [],
    storyLikes: [], storiesViewed: [], music: [], reposts: [],
  });

  it('counts places and flags as travel only where asked', () => {
    expect(themesOf('Norway 🇳🇴', true)).toEqual(new Set(['Travel']));
    expect(themesOf('Montenegro', true)).toEqual(new Set(['Travel']));
    expect(themesOf('Hecho en España').size).toBe(0);
    expect(themesOf('unas ideas de plantilla natural').size).toBe(0);
  });

  it('leaves out of not-your-vibe what you also asked for more of', () => {
    const d = empty();
    d.seeMore = ['funny cat', 'funny dog', 'pasta night'];
    d.seeLess = ['funny prank', 'football highlights'];
    expect(computeVibe(d).notVibe).toEqual(['Sports']);
  });
});

describe('years', () => {
  const withLikes = (dates: [number, number][]): RawData => ({
    threads: [], comments: [], saved: [], posts: [], stories: [], reels: [],
    followers: [], following: [], adTopics: [], advertisers: 0,
    collections: [], searches: [], seeMore: [], seeLess: [], found: [],
    storyLikes: [], storiesViewed: [], music: [], reposts: [],
    likes: dates.map(([y, m]) => ({ t: new Date(y, m, 15).getTime(), owner: 'a' })),
  });

  it('offers only years with activity in at least 3 months', () => {
    // 2025: lots of likes, but only in December. 2026: four months.
    const data = withLikes([
      ...Array.from({ length: 50 }, () => [2025, 11] as [number, number]),
      [2026, 0], [2026, 1], [2026, 4], [2026, 8],
    ]);
    expect(availableYears(data)).toEqual([2026]);
    expect(defaultYear(availableYears(data), new Date(2026, 11, 10))).toBe(2026);
  });

  it('still offers the best year when none has 3 months', () => {
    expect(availableYears(withLikes([[2024, 1], [2024, 2], [2025, 3]]))).toEqual([2024]);
    expect(availableYears(withLikes([]))).toEqual([]);
  });
});
