<script lang="ts">
  import { drawShareCard } from '../lib/sharecard';
  import type { Stats } from '../lib/types';

  let { stats, onreplay }: { stats: Stats; onreplay: () => void } = $props();

  let hideNames = $state(true);
  let url = $state<string | null>(null);
  let file = $state<File | null>(null);
  const canShareFiles = $derived(
    file !== null && typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file] }),
  );

  $effect(() => {
    let cancelled = false;
    let made: string | null = null;
    const hide = hideNames;
    drawShareCard(stats, hide).then((canvas) =>
      canvas.toBlob((blob) => {
        if (cancelled || !blob) return;
        made = URL.createObjectURL(blob);
        url = made;
        file = new File([blob], `gram-recap-${stats.year}.png`, { type: 'image/png' });
      }, 'image/png'),
    );
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  });

  async function share() {
    if (!file) return;
    try {
      await navigator.share({ files: [file], title: `My ${stats.year} on Instagram` });
    } catch {
      // The user closed the share sheet.
    }
  }
</script>

<div class="share">
  <div class="preview">
    {#if url}
      <img src={url} alt="Your share image: a summary of your {stats.year} on Instagram" />
    {/if}
  </div>
  {#if url}
    <a class="save" href={url} download="gram-recap-{stats.year}.png">Save image</a>
  {/if}
  <div class="quiet">
    {#if canShareFiles}<button onclick={share}>Share…</button>{/if}
    <button onclick={() => (hideNames = !hideNames)} aria-pressed={!hideNames}>{hideNames ? 'Show names' : 'Hide names'}</button>
    <button onclick={onreplay}>Watch again</button>
  </div>
</div>

<style>
  .share {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.8cqh;
    width: 100%;
  }
  .preview {
    height: 60cqh;
    max-width: 100%;
    aspect-ratio: 9 / 16;
    border-radius: 18px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.06);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.14);
  }
  img {
    width: 100%;
    height: 100%;
    display: block;
  }
  .save {
    width: calc(60cqh * 9 / 16);
    max-width: 100%;
    min-height: 50px;
    border-radius: 999px;
    display: grid;
    place-items: center;
    background: var(--accent);
    color: #0d0e0b;
    font-weight: 700;
    font-size: 17px;
    text-decoration: none;
  }
  .save:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 3px;
  }
  .quiet {
    display: flex;
    gap: 6px;
  }
  .quiet button {
    min-height: 44px;
    padding: 0 10px;
    border: 0;
    background: none;
    color: var(--muted);
    font-weight: 600;
    font-size: 15px;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .quiet button:hover {
    color: var(--ink);
  }
</style>
