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
  const hero = t.dmsSent >= t.likes ? { n: t.dmsSent, label: 'messages sent' } : { n: t.likes, label: 'posts double-tapped' };
  const other = hero.label === 'messages sent' ? { n: t.likes, label: 'Likes given' } : { n: t.dmsSent, label: 'Messages sent' };

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';

  // Title
  ctx.fillStyle = p.accent;
  fitFont(ctx, `My ${s.year} on Instagram`, DISPLAY, 400, 86, 900);
  ctx.fillText(`My ${s.year} on Instagram`, W / 2, 640);

  // Hero number, glowing
  ctx.save();
  ctx.shadowColor = rgba(p.accent, 0.55);
  ctx.shadowBlur = 70;
  fitFont(ctx, fmt(hero.n), DISPLAY, 400, 250, 940);
  ctx.fillText(fmt(hero.n), W / 2, 900);
  ctx.restore();

  ctx.fillStyle = '#f2f1ea';
  ctx.font = `600 46px ${BODY}`;
  ctx.fillText(hero.label, W / 2, 985);

  // Grid of stats
  const cells: [string, string][] = [
    [other.label, fmt(other.n)],
    ['Stories posted', fmt(t.stories)],
    ['#1 person', name(s.topPeople[0]?.name)],
    ['Peak hour', s.clock.total ? hourLabel(s.clock.peakHour) : '—'],
    ['Most liked', name(s.likes.top?.name)],
    ['Personality', s.archetype.name.replace(/^The /, '')],
  ];
  const colX = [300, 780];
  cells.forEach(([label, value], i) => {
    const x = colX[i % 2];
    const y = 1140 + Math.floor(i / 2) * 180;
    ctx.fillStyle = '#b9b8ae';
    ctx.font = `600 34px ${BODY}`;
    ctx.fillText(label, x, y);
    ctx.fillStyle = p.accent;
    fitFont(ctx, value, DISPLAY, 400, 62, 440);
    ctx.fillText(value, x, y + 74);
  });

  // Footer
  ctx.fillStyle = p.accent;
  ctx.beginPath();
  ctx.arc(116, 1790, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0d0e0b';
  ctx.beginPath();
  ctx.arc(116, 1790, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f2f1ea';
  ctx.font = `400 40px ${DISPLAY}`;
  ctx.fillText('GRAM RECAP', W - 96, 1806);

  return canvas;
}
