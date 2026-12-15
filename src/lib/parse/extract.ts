import type { DataKind, Interaction, Message, RawData, Thread } from '../types';
import { parseExportJson } from './encoding';
import type { ExportFile } from './source';

/*
 * Meta moves folders around between export versions and has changed some file
 * shapes over the years, so files are recognised by name, and records are read
 * with tolerant helpers that look in every place a value has been seen.
 */

type Kind = Exclude<DataKind, 'messages'> | 'message';

const RULES: [RegExp, Kind][] = [
  [/(^|\/)personal_information\.json$/, 'profile'],
  [/(^|\/)messages\/inbox\/[^/]+\/message_\d+\.json$/, 'message'],
  [/(^|\/)liked_posts\.json$/, 'likes'],
  [/(^|\/)(post_comments(_\d+)?|reels_comments)\.json$/, 'comments'],
  [/(^|\/)posts_\d+\.json$/, 'posts'],
  [/(^|\/)stories\.json$/, 'stories'],
  [/(^|\/)reels\.json$/, 'reels'],
  [/(^|\/)saved_posts\.json$/, 'saved'],
  [/(^|\/)followers(_\d+)?\.json$/, 'followers'],
  [/(^|\/)following\.json$/, 'following'],
  [/(^|\/)(recommended_topics|your_topics)\.json$/, 'topics'],
  [/(^|\/)advertisers_using_your_activity_or_information\.json$/, 'advertisers'],
];

export function classify(path: string): Kind | null {
  for (const [re, kind] of RULES) if (re.test(path)) return kind;
  return null;
}

type Json = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** The list of records in a file: the root array, or the first array property. */
function records(json: Json): Json[] {
  if (Array.isArray(json)) return json;
  if (json && typeof json === 'object') {
    for (const v of Object.values(json)) if (Array.isArray(v)) return v;
  }
  return [];
}

function toMs(n: unknown): number | undefined {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return undefined;
  return n > 1e12 ? n : n * 1000;
}

function timestampOf(r: Json): number | undefined {
  if (!r || typeof r !== 'object') return undefined;
  const direct = toMs(r.timestamp) ?? toMs(r.creation_timestamp) ?? toMs(r.timestamp_ms);
  if (direct) return direct;
  const sld = r.string_list_data?.[0];
  if (sld && toMs(sld.timestamp)) return toMs(sld.timestamp);
  if (r.string_map_data && typeof r.string_map_data === 'object') {
    for (const v of Object.values<Json>(r.string_map_data)) {
      const t = toMs(v?.timestamp);
      if (t) return t;
    }
  }
  const media = r.media?.[0];
  if (media) return toMs(media.creation_timestamp) ?? toMs(media.timestamp);
  return undefined;
}

/** Looks through Meta's newer `label_values` shape for a value with one of the given labels. */
function labelValue(r: Json, labels: string[]): string | undefined {
  const stack: Json[] = Array.isArray(r?.label_values) ? [...r.label_values] : [];
  while (stack.length) {
    const lv = stack.shift();
    if (!lv || typeof lv !== 'object') continue;
    if (typeof lv.label === 'string' && labels.includes(lv.label.toLowerCase())) {
      if (typeof lv.value === 'string' && lv.value) return lv.value;
    }
    if (Array.isArray(lv.dict)) stack.push(...lv.dict);
    if (Array.isArray(lv.vec)) stack.push(...lv.vec);
  }
  return undefined;
}

/**
 * Distinct advertisers in advertisers_using_your_activity_or_information.json.
 * Older exports: a list of records under `ig_custom_audiences_all_types`.
 * Newer exports (2025+): `label_values`, one entry per kind of match, each with
 * a `vec` list of `{ value: name }`. An advertiser can appear under several
 * kinds, so names are counted once.
 */
function advertiserCount(json: Json): number {
  if (Array.isArray(json?.label_values)) {
    const names = new Set<string>();
    for (const lv of json.label_values) {
      for (const item of Array.isArray(lv?.vec) ? lv.vec : []) {
        const name = typeof item?.value === 'string' ? item.value.trim() : '';
        if (name) names.add(name.toLowerCase());
      }
    }
    return names.size;
  }
  if (Array.isArray(json?.ig_custom_audiences_all_types)) return json.ig_custom_audiences_all_types.length;
  return records(json).length;
}

function mapValue(r: Json, keys: string[]): string | undefined {
  const m = r?.string_map_data;
  if (!m || typeof m !== 'object') return undefined;
  for (const [k, v] of Object.entries<Json>(m)) {
    if (keys.includes(k.toLowerCase()) && typeof v?.value === 'string' && v.value) return v.value;
  }
  return undefined;
}

function ownerOf(r: Json): string | undefined {
  if (typeof r?.title === 'string' && r.title.trim()) return r.title.trim();
  return (
    mapValue(r, ['media owner', 'owner', 'username']) ??
    labelValue(r, ['username', 'owner', 'media owner', 'author'])
  );
}

function interactions(json: Json, withText = false): Interaction[] {
  const out: Interaction[] = [];
  for (const r of records(json)) {
    const t = timestampOf(r);
    if (!t) continue;
    const item: Interaction = { t, owner: ownerOf(r) };
    if (withText) {
      const text = mapValue(r, ['comment']) ?? labelValue(r, ['comment']);
      if (text) item.text = text;
    }
    out.push(item);
  }
  return out;
}

/** Followers and following: the account is in `title` or in string_list_data[0].value. */
function relationships(json: Json): Interaction[] {
  const out: Interaction[] = [];
  for (const r of records(json)) {
    const sld = r?.string_list_data?.[0];
    const owner = (typeof sld?.value === 'string' && sld.value) || (typeof r?.title === 'string' && r.title) || undefined;
    out.push({ t: timestampOf(r) ?? 0, owner });
  }
  return out;
}

function timestamps(json: Json): number[] {
  const out: number[] = [];
  for (const r of records(json)) {
    const t = timestampOf(r);
    if (t) out.push(t);
  }
  return out;
}

// Messages Instagram writes itself, which shouldn't count as words.
const SYSTEM_MESSAGE =
  /^(liked a message|.* sent an attachment\.?|you sent an attachment\.?|reacted .* to your message.*|.* replied to your story|you replied to their story|.* mentioned you in their story|.* started a video chat|video chat ended|.* missed a video chat|.* changed the group photo|.* named the group .*|.* added .* to the group|.* left the group\.?|.* sent a voice message\.?|this message was unsent\.?)$/i;

interface RawThread {
  id: string;
  title: string;
  participants: string[];
  msgs: { sender: string; t: number; share: boolean; text?: string }[];
}

export interface ExtractProgress {
  (done: number, total: number, label: string): void;
}

const LABELS: Record<Kind, string> = {
  profile: 'Profile',
  message: 'Messages',
  likes: 'Likes',
  comments: 'Comments',
  posts: 'Posts',
  stories: 'Stories',
  reels: 'Reels',
  saved: 'Saved posts',
  followers: 'Followers',
  following: 'Following',
  topics: 'Ad topics',
  advertisers: 'Advertisers',
};

export async function extract(files: ExportFile[], onProgress?: ExtractProgress): Promise<RawData> {
  const data: RawData = {
    threads: [],
    likes: [],
    comments: [],
    saved: [],
    posts: [],
    stories: [],
    reels: [],
    followers: [],
    following: [],
    adTopics: [],
    advertisers: 0,
    found: [],
  };
  const found = new Set<DataKind>();
  const threads = new Map<string, RawThread>();

  const wanted = files
    .map((f) => ({ f, kind: classify(f.path) }))
    .filter((x): x is { f: ExportFile; kind: Kind } => x.kind !== null);

  let done = 0;
  for (const { f, kind } of wanted) {
    onProgress?.(done, wanted.length, LABELS[kind]);
    let json: Json;
    try {
      json = parseExportJson(await f.read());
    } catch {
      done++;
      continue; // A broken file shouldn't stop the rest.
    }
    found.add(kind === 'message' ? 'messages' : kind);

    switch (kind) {
      case 'profile': {
        const p = records(json)[0] ?? json;
        data.username ??= mapValue(p, ['username']) ?? labelValue(p, ['username']);
        data.name ??= mapValue(p, ['name']) ?? labelValue(p, ['name']);
        break;
      }
      case 'message': {
        const id = f.path.replace(/\/message_\d+\.json$/, '');
        let t = threads.get(id);
        if (!t) {
          t = {
            id,
            title: typeof json.title === 'string' ? json.title : '',
            participants: (json.participants ?? []).map((p: Json) => String(p?.name ?? '')).filter(Boolean),
            msgs: [],
          };
          threads.set(id, t);
        }
        for (const m of json.messages ?? []) {
          const ts = toMs(m?.timestamp_ms);
          if (!ts || typeof m.sender_name !== 'string') continue;
          const content = typeof m.content === 'string' ? m.content : undefined;
          const share = Boolean(m.share?.link || m.share?.original_content_owner);
          t.msgs.push({
            sender: m.sender_name,
            t: ts,
            share,
            text: content && !share && !SYSTEM_MESSAGE.test(content) ? content : undefined,
          });
        }
        break;
      }
      case 'likes':
        data.likes.push(...interactions(json));
        break;
      case 'comments':
        data.comments.push(...interactions(json, true));
        break;
      case 'saved':
        data.saved.push(...interactions(json));
        break;
      case 'posts':
        data.posts.push(...timestamps(json));
        break;
      case 'stories':
        data.stories.push(...timestamps(json));
        break;
      case 'reels':
        data.reels.push(...timestamps(json));
        break;
      case 'followers':
        data.followers.push(...relationships(json));
        break;
      case 'following':
        data.following.push(...relationships(json));
        break;
      case 'topics':
        for (const r of records(json)) {
          const name = mapValue(r, ['name']) ?? labelValue(r, ['name']) ?? (typeof r?.title === 'string' ? r.title : undefined);
          if (name) data.adTopics.push(name);
        }
        break;
      case 'advertisers':
        data.advertisers += advertiserCount(json);
        break;
    }
    done++;
  }
  onProgress?.(done, wanted.length, 'Done');

  data.threads = finishThreads([...threads.values()], data.name);
  data.found = [...found];
  return data;
}

/**
 * Message senders are display names, not usernames. The user is whoever takes
 * part in the most threads (their profile name, when it matches, settles ties).
 */
function finishThreads(raw: RawThread[], profileName?: string): Thread[] {
  const seen = new Map<string, number>();
  for (const t of raw) for (const p of new Set(t.participants)) seen.set(p, (seen.get(p) ?? 0) + 1);
  let me = profileName && seen.has(profileName) ? profileName : undefined;
  if (!me || (seen.get(me) ?? 0) < raw.length / 2) {
    me = [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? me;
  }

  return raw
    .map((t) => {
      const others = t.participants.filter((p) => p !== me);
      const msgs: Message[] = t.msgs
        .map((m) => ({ t: m.t, me: m.sender === me, share: m.share, text: m.text }))
        .sort((a, b) => a.t - b.t);
      return {
        id: t.id,
        title: t.title || others.join(', ') || 'Unknown',
        group: others.length > 1,
        msgs,
      };
    })
    .filter((t) => t.msgs.length > 0);
}
