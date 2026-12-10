<script lang="ts">
  import type { Palette } from '../lib/palettes';

  let { palette }: { palette: Palette } = $props();

  // Fixed spots, so the glow looks composed rather than random.
  // Percentages of the blob layer, which overhangs the frame by 10% on each side.
  const TOP = [
    { x: -12, y: 2, w: 58, h: 24 },
    { x: 26, y: -2, w: 56, h: 22 },
    { x: 62, y: 4, w: 52, h: 24 },
    { x: 6, y: 16, w: 44, h: 12 },
    { x: 50, y: 18, w: 54, h: 12 },
  ];
  // The bottom glow sits lower and quieter, so the footer stays readable.
  const BOTTOM = TOP.map((b) => ({ ...b, y: 106 - b.y - b.h, h: b.h * 0.8 }));

  const blobs = $derived(
    [
      ...(palette.at !== 'bottom' ? TOP.map((b, i) => ({ ...b, c: palette.blobs[i % palette.blobs.length] })) : []),
      ...(palette.at !== 'top'
        ? BOTTOM.slice(0, palette.at === 'both' ? 3 : 5).map((b, i) => ({
            ...b,
            c: palette.blobs[(i + 1) % palette.blobs.length],
            low: true,
          }))
        : []),
    ].map((b, i) => ({ ...b, delay: -i * 3.7, dur: 16 + (i % 3) * 5 })),
  );
</script>

<div class="aura" aria-hidden="true" style:--accent={palette.accent}>
  <div class="blobs">
    {#each blobs as b}
      <span
        style:left="{b.x}%"
        style:top="{b.y}%"
        style:width="{b.w}%"
        style:height="{b.h}%"
        style:background={b.c}
        style:opacity={'low' in b ? 0.6 : 0.9}
        style:animation-delay="{b.delay}s"
        style:animation-duration="{b.dur}s"
      ></span>
    {/each}
  </div>
  <div class="floor"></div>
  <div class="grain"></div>
</div>

<style>
  .aura {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background: var(--bg);
    pointer-events: none;
  }
  .blobs {
    position: absolute;
    inset: -10%;
    filter: blur(clamp(28px, 7cqw, 64px)) saturate(1.25);
  }
  .blobs span {
    position: absolute;
    border-radius: 50%;
    opacity: 0.9;
    animation: drift ease-in-out infinite alternate;
  }
  /* The soft pool of light under the text, as in a stage spotlight. */
  .floor {
    position: absolute;
    inset: 0;
    background:
      radial-gradient(70% 22% at 50% 52%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 70%),
      radial-gradient(90% 18% at 50% 104%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%);
  }
  @keyframes drift {
    from {
      transform: translate(-4%, -3%) scale(1);
    }
    to {
      transform: translate(5%, 4%) scale(1.12);
    }
  }
</style>
