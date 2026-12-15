/** A timestamped thing the user did or that happened to them. `t` is milliseconds. */
export interface Interaction {
  t: number;
  /** The other account involved (the post's owner, the follower...), when known. */
  owner?: string;
  text?: string;
}

export interface Message {
  t: number;
  me: boolean;
  share: boolean;
  text?: string;
}

export interface Thread {
  id: string;
  title: string;
  group: boolean;
  msgs: Message[];
}

/** Everything we keep from an export, normalised. Lives only in the worker's memory. */
export interface RawData {
  username?: string;
  name?: string;
  threads: Thread[];
  likes: Interaction[];
  comments: Interaction[];
  saved: Interaction[];
  posts: number[];
  stories: number[];
  reels: number[];
  followers: Interaction[];
  following: Interaction[];
  adTopics: string[];
  advertisers: number;
  /** Saved collections: the names you gave them and how many posts each holds. */
  collections: { name: string; items: number }[];
  /** Words and phrases you searched for. */
  searches: string[];
  /** Captions of posts and reels you asked to see more of. */
  seeMore: string[];
  /** Things you asked to see less of: captions of "not interested" posts, see-less topics, removed ad categories. */
  seeLess: string[];
  /** Stories you liked, and stories you viewed (Meta keeps only about the last month of views). */
  storyLikes: Interaction[];
  storiesViewed: Interaction[];
  /** Songs you saved in Instagram's music library. */
  music: { t: number; title: string; artist?: string }[];
  /** Posts you reposted: who posted them, and the caption (text). */
  reposts: Interaction[];
  /** Which kinds of data were found, for the "what we read" list. */
  found: DataKind[];
}

export type DataKind =
  | 'profile'
  | 'messages'
  | 'likes'
  | 'comments'
  | 'posts'
  | 'stories'
  | 'reels'
  | 'saved'
  | 'followers'
  | 'following'
  | 'topics'
  | 'advertisers'
  | 'collections'
  | 'searches'
  | 'feedback'
  | 'notInterested'
  | 'seeLessTopics'
  | 'adPreferences'
  | 'storyLikes'
  | 'storiesViewed'
  | 'music'
  | 'reposts';

export interface Ranked {
  name: string;
  count: number;
}

export interface Stats {
  year: number;
  username?: string;
  name?: string;
  totals: {
    likes: number;
    comments: number;
    dmsSent: number;
    dmsReceived: number;
    posts: number;
    stories: number;
    reels: number;
    saved: number;
    sharesSent: number;
  };
  /** Busiest threads. `months` is messages per month, Jan–Dec. */
  topPeople: (Ranked & { sent: number; months: number[] })[];
  /** `exchange`: you and the person you sent most to, both directions. */
  shares: { sent: number; topTo?: Ranked; topFrom?: Ranked; exchange?: { name: string; sent: number; received: number } };
  reply: { medianMinutes: number | null; samples: number; fastest?: { name: string; medianMinutes: number } };
  clock: {
    hours: number[];
    total: number;
    peakHour: number;
    nightShare: number;
    busiestWeekday: number;
    /** Activity per weekday, Sunday first. */
    weekdays: number[];
    busiestDate?: { date: string; count: number };
  };
  /** `days`: likes per day of the year, 1 January first. */
  likes: { total: number; top?: Ranked; perDay: number; days: number[] };
  comments: { total: number; top?: Ranked };
  words: { emoji: Ranked[]; words: Ranked[] };
  made: { posts: number; stories: number; reels: number; bestMonth: number | null; months: number[] };
  saved: { total: number; top?: Ranked };
  /** Whose stories you like most. Views cover only about the last month, so they're a side note. */
  storyBinge: { likes: number; top: Ranked[]; viewed: number; topViewed?: Ranked; viewDays: number };
  /** Songs you saved this year, newest first. */
  soundtrack: { total: number; songs: { title: string; artist?: string }[] };
  reposts: { total: number; top?: Ranked; theme?: string };
  circle: { newFollowers: number; newFollowing: number; followers: number; following: number; mutuals: number };
  ads: { advertisers: number };
  /** Themes that show up across saves, searches and "see more" reels. All time, not per year. */
  vibe: Vibe;
  archetype: { name: string; blurb: string; tags: string[]; icon: ArchetypeIcon; why: { value: string; label: string }[] };
}

export type ArchetypeIcon = 'chat' | 'play' | 'eye' | 'story' | 'bookmark' | 'flame' | 'star' | 'wave';

/** Where a vibe theme was found. 'instagram' is Instagram's own topic list, in older exports. */
export type VibeSource = 'saved' | 'searches' | 'reels' | 'instagram';

export interface Vibe {
  /** Strongest first. Themes found in more places rank higher. */
  themes: { name: string; from: VibeSource[] }[];
  /** Things you asked to see less of, as themes where possible. */
  notVibe: string[];
  /** Which sources had anything to read, for the slide's small print. */
  sources: VibeSource[];
}

export type ExportInput =
  | { kind: 'zip'; files: File[] }
  | { kind: 'folder'; files: { path: string; file: File }[] }
  | { kind: 'sample' };

export type ToWorker = { type: 'load'; input: ExportInput } | { type: 'stats'; year: number };

export type FromWorker =
  | { type: 'progress'; done: number; total: number; label: string }
  | { type: 'loaded'; years: number[]; defaultYear: number; found: DataKind[] }
  | { type: 'stats'; stats: Stats }
  | { type: 'error'; message: string };
