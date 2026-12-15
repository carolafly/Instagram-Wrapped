import { PALETTES, type Palette } from './palettes';
import { fmt, hourLabel, mask } from './format';
import type { Stats } from './types';

const W = 1080;
const H = 1920;
const DISPLAY = '"Archivo Black"';
const BODY = '"Instrument Sans"';

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/** Draws one soft, blurred blob as a radial gradient (works in every browser, unlike ctx.filter). */
function blob(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, color: string) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(color, 0.95));
  g.addColorStop(0.45, rgba(color, 0.6));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

function fitFont(ctx: CanvasRenderingContext2D, text: string, family: string, weight: number, size: number, maxWidth: number) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && s > 12) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

export type ShareKind = 'summary' | 'personality' | 'person' | 'inner' | 'storyBinge' | 'clock' | 'words' | 'vibe';

/** The images you can save, in the order the picker shows them. `names`: shows other people's names. */
export const SHARE_KINDS: { id: ShareKind; label: string; names: boolean; available: (s: Stats) => boolean }[] = [
  { id: 'summary', label: 'Summary', names: true, available: () => true },
  { id: 'personality', label: 'Personality', names: false, available: () => true },
  { id: 'person', label: '#1 person', names: true, available: (s) => s.topPeople.length > 0 },
  { id: 'inner', label: 'Inner circle', names: true, available: (s) => s.topPeople.length > 1 },
  { id: 'storyBinge', label: 'Story binge', names: true, available: (s) => (s.storyBinge.top[0]?.count ?? 0) >= 3 },
  { id: 'clock', label: 'Your hours', names: false, available: (s) => s.clock.total > 0 },
  { id: 'words', label: 'Your words', names: false, available: (s) => s.words.words.length + s.words.emoji.length > 0 },
  { id: 'vibe', label: 'Your vibe', names: false, available: (s) => s.vibe.themes.length > 0 },
];

const PALETTE_OF: Record<ShareKind, Palette> = {
  summary: PALETTES.lime,
  personality: PALETTES.pink,
  person: PALETTES.orange,
  inner: PALETTES.lavender,
  storyBinge: PALETTES.cyan,
  clock: PALETTES.lavender,
  words: PALETTES.orange,
  vibe: PALETTES.lavender,
};

const X = 96;
const MAXW = W - X * 2;
const INK = '#f2f1ea';
const MUTED = '#c9c5bc';
const MONTH_LETTERS = 'JFMAMJJASOND'.split('');
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Near-black, a glow across the top, and film grain. */
function ground(ctx: CanvasRenderingContext2D, p: Palette) {
  const c = (i: number) => p.blobs[i % p.blobs.length];
  ctx.fillStyle = '#0d0e0b';
  ctx.fillRect(0, 0, W, H);
  blob(ctx, 120, 120, 560, 300, c(0));
  blob(ctx, 640, 60, 600, 280, c(1));
  blob(ctx, 980, 260, 420, 220, c(2));
  blob(ctx, 380, 300, 420, 160, c(3));
  blob(ctx, 860, 420, 520, 180, c(4));
  blob(ctx, W / 2, H + 120, 900, 420, c(4));
  blob(ctx, W / 2, 900, 700, 260, '#1a1d12');

  const n = document.createElement('canvas');
  n.width = n.height = 256;
  const nctx = n.getContext('2d')!;
  const img = nctx.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 26;
  }
  nctx.putImageData(img, 0, 0);
  ctx.fillStyle = ctx.createPattern(n, 'repeat')!;
  ctx.fillRect(0, 0, W, H);
}

/** Splits text into lines that fit, at the largest size up to `size` that keeps it to `maxLines`. */
function fitLines(ctx: CanvasRenderingContext2D, text: string, family: string, size: number, maxWidth: number, maxLines = 2) {
  const words = text.split(' ');
  for (let s = size; s >= 24; s -= 4) {
    ctx.font = `400 ${s}px ${family}`;
    const lines: string[] = [];
    let line = '';
    for (const w of words) {
      const next = line ? `${line} ${w}` : w;
      if (ctx.measureText(next).width <= maxWidth || !line) line = next;
      else {
        lines.push(line);
        line = w;
      }
    }
    lines.push(line);
    if (lines.length <= maxLines && lines.every((l) => ctx.measureText(l).width <= maxWidth)) return { lines, size: s };
  }
  return { lines: [text], size: fitFont(ctx, text, family, 400, 24, maxWidth) };
}

function glowText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, color: string, blur = 60) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = rgba(color, 0.5);
  ctx.shadowBlur = blur;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string) {
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, w), h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function title(ctx: CanvasRenderingContext2D, text: string, color: string, y = 560) {
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  fitFont(ctx, text, DISPLAY, 400, 84, MAXW);
  ctx.fillText(text, W / 2, y);
}

function footer(ctx: CanvasRenderingContext2D, s: Stats) {
  ctx.textAlign = 'left';
  ctx.fillStyle = MUTED;
  ctx.font = `600 40px ${BODY}`;
  ctx.fillText(s.username ? `@${s.username} · ${s.year}` : String(s.year), X, 1840);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#a8a49b';
  ctx.font = `400 36px ${DISPLAY}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('GRAM RECAP', W - X + 6, 1840);
  ctx.letterSpacing = '0px';
}

/** Vertical bars with letters under them; the peak is lit. */
function barStrip(ctx: CanvasRenderingContext2D, values: number[], labels: string[], peak: number, top: number, height: number, accent: string) {
  const gap = 14;
  const bw = (MAXW - gap * (values.length - 1)) / values.length;
  const max = Math.max(1, ...values);
  values.forEach((v, i) => {
    const h = Math.max(6, (v / max) * height);
    const x = X + i * (bw + gap);
    ctx.beginPath();
    ctx.roundRect(x, top + height - h, bw, h, [10, 10, 0, 0]);
    ctx.fillStyle = i === peak ? accent : rgba(accent, 0.4);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = i === peak ? accent : MUTED;
    ctx.font = `${i === peak ? 700 : 600} 40px ${BODY}`;
    ctx.fillText(labels[i], x + bw / 2, top + height + 56);
  });
}

function rate(s: Stats, n: number) {
  const now = new Date();
  const days = s.year === now.getFullYear() ? Math.max(1, Math.ceil((now.getTime() - new Date(s.year, 0, 1).getTime()) / 86400000)) : 365;
  const daily = n / days;
  return daily >= 1 ? `about ${fmt(Math.round(daily))} a day` : `about ${fmt(Math.round(daily * 7))} a week`;
}

const STARBURST = new Path2D('M75 4l15 18 23-4 4 23 20 12-11 21 11 21-20 12-4 23-23-4-15 18-15-18-23 4-4-23-20-12 11-21-11-21 20-12 4-23 23 4z');
const ICONS: Record<string, string> = {
  chat: 'M4 5h16v11H9l-5 4z',
  play: 'M8 5v14l11-7z',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z',
  bookmark: 'M6 3h12v18l-6-4-6 4z',
  flame: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-6 1-9z',
  star: 'M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z',
  wave: 'M3 14c3-4 5-4 7 0s4 4 7 0 4-2 4-2',
};

/** A 9:16 image of one part of your recap, drawn entirely on this device. */
export async function drawShareCard(s: Stats, hideNames: boolean, kind: ShareKind = 'summary'): Promise<HTMLCanvasElement> {
  await Promise.all([
    document.fonts.load(`400 100px ${DISPLAY}`),
    document.fonts.load(`600 40px ${BODY}`),
    document.fonts.load(`700 40px ${BODY}`),
  ]);

  const p = PALETTE_OF[kind];
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ground(ctx, p);
  ctx.textBaseline = 'alphabetic';
  const name = (x?: string) => (x ? (hideNames ? mask(x) : x) : '—');

  if (kind === 'summary') drawSummary(ctx, s, p, name);
  else {
    ({ personality: drawPersonality, person: drawPerson, inner: drawInner, storyBinge: drawStoryBinge, clock: drawClock, words: drawWords, vibe: drawVibe })[kind](ctx, s, p, name);
    footer(ctx, s);
  }
  return canvas;
}

type Drawer = (ctx: CanvasRenderingContext2D, s: Stats, p: Palette, name: (x?: string) => string) => void;

const drawSummary: Drawer = (ctx, s, p, name) => {
  const t = s.totals;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  // Who and when
  ctx.fillStyle = p.accent;
  const who = s.username ? `@${s.username} · ${s.year}` : `My ${s.year}`;
  fitFont(ctx, who, DISPLAY, 400, 56, MAXW);
  ctx.fillText(who, X, 620);

  // The personality, on up to two lines
  const title = s.archetype.name;
  ctx.save();
  ctx.shadowColor = rgba(p.accent, 0.5);
  ctx.shadowBlur = 60;
  ctx.font = `400 132px ${DISPLAY}`;
  const words = title.split(' ');
  let lines = [title];
  if (ctx.measureText(title).width > MAXW && words.length > 1) {
    const cut = Math.ceil(words.length / 2);
    lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
  }
  const size = Math.min(...lines.map((l) => fitFont(ctx, l, DISPLAY, 400, 132, MAXW)));
  ctx.font = `400 ${size}px ${DISPLAY}`;
  lines.forEach((l, i) => ctx.fillText(l, X, 790 + i * size * 1.02));
  ctx.restore();

  // Four big numbers
  const cells: [string, string][] = [
    [t.dmsSent ? fmt(t.dmsSent) : fmt(t.stories), t.dmsSent ? 'messages' : 'stories'],
    [fmt(t.likes), 'likes'],
    [s.clock.total ? hourLabel(s.clock.peakHour) : '—', 'your hour'],
    [s.vibe.themes[0]?.name ?? fmt(t.posts + t.reels), s.vibe.themes[0] ? 'your vibe' : 'posts & reels'],
  ];
  const top = 790 + lines.length * size * 1.02 + 150;
  cells.forEach(([value, label], i) => {
    const x = X + (i % 2) * (MAXW / 2 + 20);
    const y = top + Math.floor(i / 2) * 250;
    ctx.fillStyle = '#f2f1ea';
    fitFont(ctx, value, DISPLAY, 400, 104, MAXW / 2 - 30);
    ctx.fillText(value, x, y);
    ctx.fillStyle = '#c9c5bc';
    ctx.font = `600 44px ${BODY}`;
    ctx.fillText(label, x, y + 62);
  });

  // #1 person
  if (s.topPeople[0]) {
    ctx.fillStyle = '#c9c5bc';
    ctx.font = `600 44px ${BODY}`;
    ctx.fillText('#1 person', X, 1640);
    ctx.fillStyle = p.accent;
    fitFont(ctx, name(s.topPeople[0].name), DISPLAY, 400, 76, MAXW);
    ctx.fillText(name(s.topPeople[0].name), X, 1730);
  }

  // Footer
  ctx.fillStyle = '#a8a49b';
  ctx.font = `400 40px ${DISPLAY}`;
  ctx.letterSpacing = '6px';
  ctx.fillText('GRAM RECAP', X, 1840);
  ctx.letterSpacing = '0px';

};

const drawPersonality: Drawer = (ctx, s, p) => {
  const a = s.archetype;
  ctx.textAlign = 'center';
  ctx.fillStyle = MUTED;
  ctx.font = `600 48px ${BODY}`;
  ctx.fillText('My Instagram personality', W / 2, 540);

  // Badge: a starburst with the persona's icon
  ctx.save();
  ctx.translate(W / 2 - 170, 600);
  ctx.scale(340 / 150, 340 / 150);
  ctx.fillStyle = p.accent;
  ctx.shadowColor = rgba(p.accent, 0.5);
  ctx.shadowBlur = 40;
  ctx.fill(STARBURST);
  ctx.restore();
  ctx.save();
  ctx.translate(W / 2 - 72, 770 - 72);
  ctx.scale(6, 6);
  ctx.strokeStyle = '#0d0e0b';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (a.icon === 'story') {
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(12, 12, 8, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.stroke(new Path2D(ICONS[a.icon] ?? ICONS.wave));
    if (a.icon === 'eye') {
      ctx.beginPath();
      ctx.arc(12, 12, 3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();

  const { lines, size } = fitLines(ctx, a.name, DISPLAY, 124, MAXW, 2);
  ctx.font = `400 ${size}px ${DISPLAY}`;
  lines.forEach((l, i) => glowText(ctx, l, W / 2, 1090 + i * size * 1.02, p.accent));
  let y = 1090 + (lines.length - 1) * size * 1.02 + 90;
  ctx.fillStyle = INK;
  fitFont(ctx, a.blurb, BODY, 600, 46, MAXW);
  ctx.fillText(a.blurb, W / 2, y);

  y += 70;
  ctx.textAlign = 'left';
  for (const w of a.why) {
    roundRect(ctx, X, y, MAXW, 112, 24, 'rgba(255,255,255,0.07)');
    ctx.fillStyle = p.accent;
    fitFont(ctx, w.value, DISPLAY, 400, 52, 230);
    ctx.fillText(w.value, X + 36, y + 74);
    ctx.fillStyle = INK;
    fitFont(ctx, w.label, BODY, 600, 40, MAXW - 320);
    ctx.fillText(w.label, X + 290, y + 70);
    y += 132;
  }
};

const drawPerson: Drawer = (ctx, s, p, name) => {
  const top = s.topPeople[0];
  title(ctx, 'My #1 person', p.accent);
  ctx.textAlign = 'center';
  const { lines, size } = fitLines(ctx, name(top.name), DISPLAY, 110, MAXW, 2);
  ctx.fillStyle = INK;
  ctx.font = `400 ${size}px ${DISPLAY}`;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, 720 + i * size * 1.02));
  let y = 720 + (lines.length - 1) * size * 1.02;
  fitFont(ctx, fmt(top.count), DISPLAY, 400, 230, MAXW);
  glowText(ctx, fmt(top.count), W / 2, y + 270, p.accent, 70);
  ctx.fillStyle = INK;
  ctx.font = `600 46px ${BODY}`;
  ctx.fillText(`messages in ${s.year} · ${rate(s, top.count)}`, W / 2, y + 350);

  // Who sent more
  y += 470;
  const theirs = top.count - top.sent;
  ctx.font = `700 42px ${BODY}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Me ${fmt(top.sent)}`, X, y);
  ctx.textAlign = 'right';
  ctx.fillText(`${name(top.name.split(/\s+/)[0])} ${fmt(theirs)}`, W - X, y);
  const mine = (MAXW - 8) * (top.sent / Math.max(1, top.count));
  ctx.beginPath();
  ctx.roundRect(X, y + 30, mine, 36, [18, 0, 0, 18]);
  ctx.fillStyle = p.accent;
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(X + mine + 8, y + 30, MAXW - 8 - mine, 36, [0, 18, 18, 0]);
  ctx.fillStyle = '#ff6a6a';
  ctx.fill();

  const peak = top.months.indexOf(Math.max(...top.months));
  barStrip(ctx, top.months, MONTH_LETTERS, peak, y + 150, 220, p.accent);
};

const drawInner: Drawer = (ctx, s, p, name) => {
  title(ctx, 'My inner circle', p.accent);
  const max = Math.max(1, s.topPeople[0].count);
  let y = 680;
  s.topPeople.slice(0, 5).forEach((person, i) => {
    roundRect(ctx, X, y, MAXW, 150, 28, i === 0 ? rgba(p.accent, 0.16) : 'rgba(255,255,255,0.06)');
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(X, y, MAXW, 150, 28);
    ctx.clip();
    ctx.fillStyle = rgba(p.accent, 0.25);
    ctx.fillRect(X, y, MAXW * (person.count / max), 150);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.fillStyle = p.accent;
    ctx.font = `400 60px ${DISPLAY}`;
    ctx.fillText(String(i + 1), X + 40, y + 96);
    ctx.fillStyle = INK;
    fitFont(ctx, name(person.name), BODY, 700, 52, MAXW - 360);
    ctx.fillText(name(person.name), X + 130, y + 94);
    ctx.textAlign = 'right';
    ctx.fillStyle = MUTED;
    ctx.font = `600 44px ${BODY}`;
    ctx.fillText(fmt(person.count), W - X - 40, y + 92);
    y += 172;
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = MUTED;
  ctx.font = `600 40px ${BODY}`;
  ctx.fillText(`Messages in ${s.year}, groups included`, W / 2, y + 60);
};

/** "SM" from "Sofía Martínez" or "sofia.mtz". */
function initials(name: string) {
  const parts = name.replace(/^@/, '').split(/[\s._-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
}

const drawStoryBinge: Drawer = (ctx, s, p, name) => {
  const b = s.storyBinge;
  const handle = (x: string) => `@${name(x)}`;
  title(ctx, 'My story binge', p.accent);
  ctx.textAlign = 'center';
  const lead = handle(b.top[0].name);
  ctx.font = `400 120px ${DISPLAY}`;
  fitFont(ctx, lead, DISPLAY, 400, 120, MAXW);
  glowText(ctx, lead, W / 2, 750, p.accent);
  ctx.fillStyle = INK;
  ctx.font = `600 46px ${BODY}`;
  ctx.fillText(`${fmt(b.top[0].count)} of my ${fmt(b.likes)} story likes`, W / 2, 840);

  // Podium: second, first, third
  const ranked = b.top.slice(0, 3).map((x, i) => ({ ...x, rank: i + 1 }));
  const order = [ranked[1], ranked[0], ranked[2]].filter(Boolean);
  const colW = (MAXW - 40) / 3;
  const base = 1720;
  const stepH: Record<number, number> = { 1: 440, 2: 300, 3: 200 };
  const avatarR: Record<number, number> = { 1: 92, 2: 72, 3: 64 };
  order.forEach((x) => {
    const slot = order.length === 3 ? [1, 0, 2][x.rank - 1] : order.indexOf(x) + (order.length === 2 ? 0.5 : 1);
    const left = X + slot * (colW + 20);
    const cx = left + colW / 2;
    const top = base - stepH[x.rank];
    ctx.beginPath();
    ctx.roundRect(left, top, colW, stepH[x.rank], [26, 26, 0, 0]);
    ctx.fillStyle = rgba(p.accent, 0.26);
    ctx.fill();
    ctx.fillStyle = p.accent;
    ctx.font = `400 84px ${DISPLAY}`;
    ctx.fillText(String(x.rank), cx, top + 100);
    ctx.fillStyle = INK;
    ctx.font = `600 40px ${BODY}`;
    ctx.fillText(fmt(x.count), cx, top + 156);

    const r = avatarR[x.rank];
    const ay = top - 90 - r;
    ctx.save();
    if (x.rank === 1) {
      ctx.shadowColor = rgba(p.accent, 0.6);
      ctx.shadowBlur = 40;
    }
    ctx.beginPath();
    ctx.arc(cx, ay, r, 0, Math.PI * 2);
    ctx.fillStyle = x.rank === 1 ? p.accent : '#8fb0ff';
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#0d0e0b';
    ctx.font = `400 ${Math.round(r * 0.7)}px ${DISPLAY}`;
    ctx.fillText(hideInitials(x.name), cx, ay + r * 0.25);
    ctx.fillStyle = INK;
    fitFont(ctx, handle(x.name), BODY, 700, 40, colW);
    ctx.fillText(handle(x.name), cx, top - 34);
  });

  function hideInitials(n: string) {
    return name(n) === n ? initials(n) : initials(n).slice(0, 1);
  }
};

const drawClock: Drawer = (ctx, s, p) => {
  title(ctx, 'When I’m on', p.accent);
  const cx = W / 2;
  const cy = 950;
  const max = Math.max(1, ...s.clock.hours);
  ctx.lineCap = 'round';
  ctx.lineWidth = 28;
  s.clock.hours.forEach((v, h) => {
    const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
    const r0 = 180;
    const len = 30 + (v / max) * 190;
    ctx.strokeStyle = h === s.clock.peakHour ? '#ffffff' : rgba(p.accent, 0.5);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
    ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
    ctx.stroke();
  });
  ctx.textAlign = 'center';
  ctx.font = `400 96px ${DISPLAY}`;
  glowText(ctx, hourLabel(s.clock.peakHour), cx, cy + 30, p.accent);
  ctx.fillStyle = MUTED;
  ctx.font = `600 40px ${BODY}`;
  ctx.fillText('my hour', cx, cy + 90);

  ctx.fillStyle = INK;
  ctx.font = `600 46px ${BODY}`;
  ctx.fillText(`${Math.round(s.clock.nightShare * 100)}% of it between 10 pm and 5 am`, W / 2, 1330);
  const week = WEEK.map((d) => s.clock.weekdays[d]);
  barStrip(ctx, week, WEEK.map((d) => WEEKDAY[d]), WEEK.indexOf(s.clock.busiestWeekday), 1420, 200, p.accent);
};

const drawWords: Drawer = (ctx, s, p) => {
  title(ctx, 'My words', p.accent);
  ctx.textAlign = 'center';
  const words = s.words.words.slice(0, 6);
  const max = Math.max(1, words[0]?.count ?? 1);
  let y = 700;
  words.forEach((w, i) => {
    const size = fitFont(ctx, w.name, DISPLAY, 400, Math.round(70 + 90 * Math.pow(w.count / max, 0.8)), MAXW);
    y += size * 1.02;
    if (i % 2 === 0) glowText(ctx, w.name, W / 2, y, p.accent, 40);
    else {
      ctx.fillStyle = INK;
      ctx.fillText(w.name, W / 2, y);
    }
  });
  const emoji = s.words.emoji.slice(0, 5);
  if (emoji.length) {
    const top = Math.max(y + 110, 1500);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(X, top - 100, MAXW, 2);
    const step = MAXW / emoji.length;
    emoji.forEach((e, i) => {
      const x = X + step * (i + 0.5);
      ctx.font = `90px ${BODY}`;
      ctx.fillText(e.name, x, top + 20);
      ctx.fillStyle = MUTED;
      ctx.font = `600 40px ${BODY}`;
      ctx.fillText(fmt(e.count), x, top + 90);
      ctx.fillStyle = INK;
    });
  }
};

const drawVibe: Drawer = (ctx, s, p) => {
  title(ctx, 'My vibe', p.accent);
  ctx.textAlign = 'center';
  let y = 700;
  s.vibe.themes.slice(0, 5).forEach((t, i) => {
    const size = fitFont(ctx, t.name, DISPLAY, 400, 130 - i * 14, MAXW);
    y += size * 1.1;
    if (i % 2 === 0) glowText(ctx, t.name, W / 2, y, p.accent, 40);
    else {
      ctx.fillStyle = INK;
      ctx.fillText(t.name, W / 2, y);
    }
  });
  if (s.vibe.notVibe.length) {
    y = Math.max(y + 130, 1450);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(X, y - 70, MAXW, 2);
    ctx.fillStyle = MUTED;
    ctx.font = `700 40px ${BODY}`;
    ctx.fillText('Not my vibe', W / 2, y);
    const text = s.vibe.notVibe.join(' · ');
    const size = fitFont(ctx, text, DISPLAY, 400, 60, MAXW);
    ctx.fillText(text, W / 2, y + size + 30);
    const w = ctx.measureText(text).width;
    ctx.fillStyle = rgba(p.accent, 0.85);
    ctx.fillRect(W / 2 - w / 2, y + size + 30 - size * 0.32, w, 5);
  }
};
