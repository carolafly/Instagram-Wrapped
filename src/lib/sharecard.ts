import { PALETTES } from './palettes';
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

/** A 9:16 summary image, drawn entirely on this device. */
export async function drawShareCard(s: Stats, hideNames: boolean): Promise<HTMLCanvasElement> {
  await Promise.all([
    document.fonts.load(`400 100px ${DISPLAY}`),
    document.fonts.load(`600 40px ${BODY}`),
    document.fonts.load(`700 40px ${BODY}`),
  ]);

  const p = PALETTES.lime;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Ground and glow
  ctx.fillStyle = '#0d0e0b';
  ctx.fillRect(0, 0, W, H);
  blob(ctx, 120, 120, 560, 300, p.blobs[0]);
  blob(ctx, 640, 60, 600, 280, p.blobs[1]);
  blob(ctx, 980, 260, 420, 220, p.blobs[2]);
  blob(ctx, 380, 300, 420, 160, p.blobs[3]);
  blob(ctx, 860, 420, 520, 180, p.blobs[4]);
  blob(ctx, W / 2, H + 120, 900, 420, p.blobs[4]);
  blob(ctx, W / 2, 900, 700, 260, '#1a1d12');

  // Grain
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

  const name = (x?: string) => (x ? (hideNames ? mask(x) : x) : '—');
  const t = s.totals;
  const X = 96;
  const MAXW = W - X * 2;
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

  return canvas;
}
