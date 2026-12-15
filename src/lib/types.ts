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
  | 'advertisers';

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
  topPeople: (Ranked & { sent: number })[];
  shares: { sent: number; topTo?: Ranked; topFrom?: Ranked };
  reply: { medianMinutes: number | null; samples: number; fastest?: { name: string; medianMinutes: number } };
  clock: {
    hours: number[];
    total: number;
    peakHour: number;
    nightShare: number;
    busiestWeekday: number;
    busiestDate?: { date: string; count: number };
  };
  likes: { total: number; top?: Ranked; perDay: number };
  comments: { total: number; top?: Ranked };
  words: { emoji: Ranked[]; words: Ranked[] };
  made: { posts: number; stories: number; reels: number; bestMonth: number | null; months: number[] };
  saved: { total: number; top?: Ranked };
  circle: { newFollowers: number; newFollowing: number; followers: number; following: number; mutuals: number };
  ads: { advertisers: number };
  /** Instagram's own interest labels for the account. Current, not per year, and not ranked. */
  vibe: { topics: string[]; total: number };
  archetype: { name: string; blurb: string; tags: string[] };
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
