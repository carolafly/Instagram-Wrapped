import { toMetaEncoding } from './parse/encoding';

/*
 * A made-up export with the same file names and shapes as a real one, for the
 * "Try it with sample data" button and for tests. Every person and account in
 * it is fictional. It is seeded, so it's the same every time.
 */

function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ME = 'Sam Sample';
const ME_USER = 'sam.sample';

const FRIENDS = [
  { name: 'Sofía Martínez', weight: 6000, mean: 2 },
  { name: 'Jordan Lee', weight: 3400, mean: 6 },
  { name: 'Priya Nair', weight: 1900, mean: 1.2 },
  { name: 'Zoë Becker', weight: 1300, mean: 9 },
  { name: 'Marcus Oyelaran', weight: 900, mean: 15 },
  { name: 'Lina Haddad', weight: 600, mean: 20 },
  { name: 'Theo Grant', weight: 380, mean: 30 },
  { name: 'Mia Novak', weight: 240, mean: 40 },
  { name: 'Kenji Watanabe', weight: 150, mean: 25 },
  { name: 'Ana Souza', weight: 90, mean: 60 },
];

// Usernames for the friends above, in the same order.
const HANDLES = ['sofia.mtz', 'jordanlee', 'priya.nair', 'zoe.bckr', 'marcus.oye', 'lina.hdd', 'theogrant', 'mia.novak', 'kenji.w', 'ana.souza'];

// Made-up songs and artists.
const SONGS: [string, string][] = [
  ['Neon Tidewater', 'The Paper Lanterns'],
  ['Slow Orbit', 'Mira Vale'],
  ['Kitchen Disco', 'Juno & the Spoons'],
  ['Late Bus Home', 'Harbor Lights Club'],
  ['Saltwater Postcards', 'Elsa Brandt'],
  ['Small Hours', 'Northbound Choir'],
];

const GROUPS = [
  { title: 'Weekend crew 🌊', members: ['Sofía Martínez', 'Jordan Lee', 'Theo Grant'], weight: 2600, mean: 4 },
  { title: 'Flat 4B', members: ['Priya Nair', 'Lina Haddad'], weight: 700, mean: 12 },
];

const CREATORS = [
  'daily.dough.bakery', 'tinyhouse.travels', 'plantdad.diaries', 'retro.synth.club', 'the.coastal.kitchen',
  'cats.of.the.alley', 'urban.sketch.notes', 'morning.run.crew', 'vinyl.sundays', 'pocket.recipes',
  'film.grain.lab', 'neon.night.walks', 'small.space.style', 'goodboy.archive', 'trail.and.tent',
  'quiet.desk.setups', 'ceramic.hands', 'bookstack.weekly', 'street.taco.map', 'lowtide.surf',
];

const PHRASES = [
  'omg wait', 'hahaha no way', 'are you coming tonight?', 'send me the pics 📸', 'I literally just saw this',
  'this is so us 😂', 'ok on my way', 'did you see the new episode', 'coffee tomorrow? ☕', 'love that ❤️',
  'lmaooo 😭', 'brunch on sunday?', 'running 5 min late sorry', 'can you believe it', 'so good!!',
  'happy birthday!! 🎉', 'miss you', 'where are you', 'the concert was unreal 🔥', 'ya llegué 🙌',
  'tacos later?', 'that sunset though 🌅', 'beach day!!', 'good morning ☀️', 'night night 🌙',
  'I need a holiday', 'pizza or sushi', 'sushi obviously 🍣', 'what are we wearing', 'see you there',
];

const COMMENTS = ['obsessed 😍', 'need this', 'so good 🔥', 'recipe please!', 'goals', 'haha love it', '👏👏', 'stunning 🌅', 'café vibes ☕'];

const COLLECTIONS: [string, number][] = [
  ['Recetas 🍰', 42],
  ['Travel ideas', 26],
  ['Apartment', 17],
  ['Cat stuff', 12],
  ['Outfits', 9],
  ['Random', 6],
];
const SEARCHES = ['sourdough recipe', 'lisbon itinerary', 'cat toys', 'ceramics class', 'vintage lamp', 'pasta carbonara', 'beach hotels'];
const SEE_MORE = [
  'Easy 15 minute pasta you need to try #recipe #foodie',
  'Our cat discovering the new box 😂 #cats',
  'Hidden beaches in Portugal 🌊 #travel',
  'Small apartment makeover on a budget #homedecor',
  'POV: your cat at 3am #funny',
  'Best street food in Lisbon #foodstagram',
  'Vinyl collection tour #music',
  'Weekend trip itinerary: 48 hours in Porto #travel',
];
const SEE_LESS = ['Champions league highlights ⚽ #football', 'Crypto tips for beginners #crypto', 'Matchday vlog #futbol'];

// Busier in the evening and late at night, like most people.
const HOUR_WEIGHTS = [5, 3, 2, 1, 0.5, 0.3, 0.5, 1.5, 3, 3, 3, 3.5, 4.5, 4, 3.5, 3.5, 4, 5, 6, 7, 8, 9, 10, 8];

const enc = (s: string) => toMetaEncoding(s);
const sec = (ms: number) => Math.floor(ms / 1000);

export function buildSampleExport(now = new Date()): Record<string, unknown> {
  const r = rng(20251231);
  const pick = <T>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  const weighted = (weights: number[]) => {
    const total = weights.reduce((a, b) => a + b, 0);
    let x = r() * total;
    for (let i = 0; i < weights.length; i++) if ((x -= weights[i]) < 0) return i;
    return weights.length - 1;
  };
  const end = now.getTime();
  const years = [now.getFullYear() - 2, now.getFullYear() - 1, now.getFullYear()];
  const yearShare = [0.35, 1, 0.8];

  /** A random moment in the year, at a realistic hour, never in the future. */
  const momentIn = (year: number) => {
    for (;;) {
      const day = new Date(year, 0, 1 + Math.floor(r() * 365));
      day.setHours(weighted(HOUR_WEIGHTS), Math.floor(r() * 60), Math.floor(r() * 60));
      if (day.getTime() < end) return day.getTime();
    }
  };
  const expGap = (meanMinutes: number) => -Math.log(1 - r()) * meanMinutes * 60000;
  const creatorWeights = CREATORS.map((_, i) => 1 / (i + 1));

  const files: Record<string, unknown> = {};

  files['personal_information/personal_information/personal_information.json'] = {
    profile_user: [
      {
        media_map_data: {},
        string_map_data: {
          Username: { href: '', value: ME_USER, timestamp: 0 },
          Name: { href: '', value: enc(ME), timestamp: 0 },
        },
      },
    ],
  };

  // Messages
  const threads = [
    ...FRIENDS.map((f) => ({ title: f.name, members: [f.name], weight: f.weight, mean: f.mean })),
    ...GROUPS,
  ];
  threads.forEach((th, idx) => {
    const messages: unknown[] = [];
    years.forEach((year, yi) => {
      let left = Math.round(th.weight * yearShare[yi]);
      while (left > 0) {
        let t = momentIn(year);
        let sender = r() < 0.5 ? ME : pick(th.members);
        const burst = Math.min(left, 6 + Math.floor(r() * 14));
        for (let i = 0; i < burst && t < end; i++) {
          const roll = r();
          const msg: Record<string, unknown> = { sender_name: enc(sender), timestamp_ms: Math.round(t), is_geoblocked_for_viewer: false };
          if (roll < 0.07) {
            msg.share = { link: `https://www.instagram.com/reel/SAMPLE${idx}${i}/`, original_content_owner: pick(CREATORS) };
            msg.content = enc(`${sender} sent an attachment.`);
          } else if (roll < 0.1) {
            msg.content = 'Liked a message';
          } else {
            msg.content = enc(pick(PHRASES));
          }
          messages.push(msg);
          left--;
          // Reply or keep talking
          if (r() < 0.6) sender = sender === ME ? pick(th.members) : ME;
          t += expGap(sender === ME ? th.mean : th.mean * 1.5);
        }
      }
    });
    messages.sort((a, b) => (b as { timestamp_ms: number }).timestamp_ms - (a as { timestamp_ms: number }).timestamp_ms);
    const folder = `${th.title.toLowerCase().replace(/[^a-z0-9]+/g, '')}_${1000 + idx}`;
    files[`your_instagram_activity/messages/inbox/${folder}/message_1.json`] = {
      participants: [...th.members, ME].map((name) => ({ name: enc(name) })),
      messages,
      title: enc(th.title),
      is_still_participant: true,
      thread_path: `inbox/${folder}`,
      magic_words: [],
    };
  });

  const interactionsFor = (perYear: number) =>
    years.flatMap((year, yi) =>
      Array.from({ length: Math.round(perYear * yearShare[yi]) }, () => ({ t: momentIn(year), owner: CREATORS[weighted(creatorWeights)] })),
    );

  files['your_instagram_activity/likes/liked_posts.json'] = {
    likes_media_likes: interactionsFor(8200).map((l) => ({
      title: l.owner,
      string_list_data: [{ href: `https://www.instagram.com/p/SAMPLE/`, value: '👍', timestamp: sec(l.t) }],
    })),
  };

  files['your_instagram_activity/comments/post_comments_1.json'] = interactionsFor(380).map((c) => ({
    media_list_data: [],
    string_map_data: {
      Comment: { value: enc(pick(COMMENTS)) },
      'Media Owner': { value: c.owner },
      Time: { timestamp: sec(c.t) },
    },
  }));

  files['your_instagram_activity/saved/saved_posts.json'] = {
    saved_saved_media: interactionsFor(310).map((s) => ({
      title: s.owner,
      string_map_data: { 'Saved on': { href: 'https://www.instagram.com/p/SAMPLE/', timestamp: sec(s.t) } },
    })),
  };

  const moments = (perYear: number) => interactionsFor(perYear).map((x) => x.t).sort((a, b) => a - b);

  files['your_instagram_activity/content/posts_1.json'] = moments(34).map((t) => ({
    media: [{ uri: 'media/posts/sample.jpg', creation_timestamp: sec(t), title: '' }],
  }));
  files['your_instagram_activity/content/stories.json'] = {
    ig_stories: moments(240).map((t) => ({ uri: 'media/stories/sample.jpg', creation_timestamp: sec(t), title: '' })),
  };
  files['your_instagram_activity/content/reels.json'] = {
    ig_reels_media: moments(9).map((t) => ({ media: [{ uri: 'media/reels/sample.mp4', creation_timestamp: sec(t), title: '' }] })),
  };

  // Followers and following, built up over several years.
  const account = (i: number) => `friend.of.sam.${i}`;
  const since = new Date(now.getFullYear() - 6, 0, 1).getTime();
  const when = () => since + Math.pow(r(), 0.7) * (end - since);
  files['connections/followers_and_following/followers_1.json'] = Array.from({ length: 640 }, (_, i) => ({
    title: '',
    media_list_data: [],
    string_list_data: [{ href: `https://www.instagram.com/${account(i)}`, value: account(i), timestamp: sec(when()) }],
  }));
  files['connections/followers_and_following/following.json'] = {
    relationships_following: Array.from({ length: 520 }, (_, i) => {
      const name = i < 410 ? account(i) : CREATORS[i % CREATORS.length] + (i >= 430 ? `.${i}` : '');
      return { title: name, string_list_data: [{ href: `https://www.instagram.com/_u/${name}`, timestamp: sec(when()) }] };
    }),
  };

  files['ads_information/instagram_ads_and_businesses/advertisers_using_your_activity_or_information.json'] = {
    ig_custom_audiences_all_types: Array.from({ length: 187 }, (_, i) => ({
      advertiser_name: `Sample Brand ${i + 1}`,
      has_data_file_custom_audience: r() < 0.5,
      has_remarketing_custom_audience: r() < 0.5,
      has_in_person_store_visit: false,
    })),
  };
  // Story likes (all years) and stories viewed (only the last month, as Meta keeps it).
  const handleWeights = FRIENDS.map((f) => f.weight);
  const handle = () => HANDLES[weighted(handleWeights)];
  const owner = (username: string) => ({
    title: 'Owner',
    dict: [{ dict: [{ label: 'URL', value: '' }, { label: 'Name', value: '' }, { label: 'Username', value: username }] }],
  });
  const storyRecord = (t: number, username: string) => ({
    timestamp: sec(t),
    media: [],
    label_values: [{ label: 'URL', value: `https://www.instagram.com/stories/${username}/`, href: '' }, owner(username)],
  });
  files['your_instagram_activity/story_interactions/story_likes.json'] = years.flatMap((year, yi) =>
    Array.from({ length: Math.round(640 * yearShare[yi]) }, () => storyRecord(momentIn(year), handle())),
  );
  files['your_instagram_activity/story_interactions/stories_viewed.json'] = Array.from({ length: 1300 }, () =>
    storyRecord(end - r() * 30 * 86400000, r() < 0.7 ? handle() : pick(CREATORS)),
  );
  files['your_instagram_activity/saved/saved_music.json'] = years.flatMap((year, yi) =>
    SONGS.slice(0, Math.max(1, Math.round(SONGS.length * yearShare[yi]))).map(([title, artist]) => ({
      timestamp: sec(momentIn(year)),
      media: [],
      label_values: [
        { label: 'Title', value: enc(title) },
        { label: 'Artist', value: enc(artist) },
      ],
    })),
  );
  files['your_instagram_activity/media/reposts.json'] = years.flatMap((year, yi) =>
    Array.from({ length: Math.round(24 * yearShare[yi]) }, () => ({
      timestamp: sec(momentIn(year)),
      media: [],
      label_values: [
        { label: 'Text', value: '' },
        {
          title: 'Media',
          dict: [{ dict: [{ label: 'Caption', value: enc(pick(SEE_MORE)) }, owner(r() < 0.4 ? CREATORS[0] : pick(CREATORS))] }],
        },
      ],
    })),
  );

  // Vibe sources, in the 2025+ label_values shape that current exports use.
  const media = (n: number) => Array.from({ length: n }, () => ({ dict: [{ label: 'URL', value: 'https://www.instagram.com/p/x/' }] }));
  files['your_instagram_activity/saved/saved_collections.json'] = COLLECTIONS.map(([name, items]) => ({
    timestamp: sec(when()),
    media: [],
    label_values: [
      { label: 'Name', value: enc(name) },
      { label: 'Type', value: 'Default' },
      { title: 'Media', dict: media(items) },
    ],
  }));
  files['logged_information/recent_searches/word_or_phrase_searches.json'] = {
    searches_keyword: SEARCHES.map((q) => ({ string_map_data: { Search: { value: enc(q) }, Time: { timestamp: sec(when()) } } })),
  };
  const post = (caption: string, feedback?: string) => ({
    timestamp: sec(when()),
    media: [],
    label_values: [
      ...(feedback ? [{ label: 'Feedback', value: feedback }] : []),
      { label: 'Surface', value: 'Reels' },
      { title: 'Media', dict: [{ dict: [{ label: 'Caption', value: enc(caption) }, { label: 'Title', value: '' }] }] },
    ],
  });
  files["ads_information/ads_and_topics/posts_you're_interested_or_not_interested_in.json"] = Array.from(
    { length: 90 },
    () => post(pick(SEE_MORE), 'See more'),
  );
  files["ads_information/ads_and_topics/posts_you're_not_interested_in.json"] = SEE_LESS.map((c) => post(c));
  files['ads_information/instagram_ads_and_businesses/ad_preferences.json'] = {
    media: [],
    label_values: [{ label: 'Removed categories', vec: [{ value: 'Alcohol' }] }],
  };

  return files;
}
