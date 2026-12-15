import { describe, expect, it } from 'vitest';
import { fixText, parseExportJson, toMetaEncoding } from './parse/encoding';
import { classify, extract } from './parse/extract';
import { openExport, type ExportFile } from './parse/source';
import { buildSampleExport } from './sample';
import { availableYears, computeStats, defaultYear } from './stats';
import { buildSlides } from './slides';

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

describe('classify', () => {
  it('finds files by name wherever Meta put them', () => {
    expect(classify('your_instagram_activity/likes/liked_posts.json')).toBe('likes');
    expect(classify('likes/liked_posts.json')).toBe('likes');
    expect(classify('your_instagram_activity/messages/inbox/sofia_123/message_2.json')).toBe('message');
    expect(classify('your_instagram_activity/content/posts_1.json')).toBe('posts');
    expect(classify('ads_information/ads_and_topics/posts_viewed.json')).toBeNull();
    expect(classify('connections/followers_and_following/followers_1.json')).toBe('followers');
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
    expect(data.adTopics).toContain('Baking');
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
    expect(s.archetype.name).toMatch(/^The /);
    expect(s.vibe.topics[0]).toBe('Baking');
    expect(s.vibe.topics).toHaveLength(8);
    expect(s.vibe.total).toBe(10);
    const ids = buildSlides(s).map((x) => x.id);
    expect(ids.indexOf('vibe')).toBeGreaterThan(ids.indexOf('circle'));
    expect(ids.indexOf('vibe')).toBeLessThan(ids.indexOf('ads'));
  });
});
