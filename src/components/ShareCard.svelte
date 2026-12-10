<script lang="ts">
  import { drawShareCard } from '../lib/sharecard';
  import type { Stats } from '../lib/types';

  let { stats }: { stats: Stats } = $props();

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
  <label class="toggle">
    <input type="checkbox" bind:checked={hideNames} />
    <span>Hide names on the image</span>
  </label>
  <div class="buttons">
    {#if url}
      <a class="btn btn-primary" href={url} download="gram-recap-{stats.year}.png">Save image</a>
    {/if}
    {#if canShareFiles}
      <button class="btn btn-ghost" onclick={share}>Share</button>
    {/if}
  </div>
</div>

<style>
  .share {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1.6cqh;
    width: 100%;
  }
  .preview {
    height: 46cqh;
    aspect-ratio: 9 / 16;
    border-radius: 16px;
    overflow: hidden;
    background: rgba(255, 255, 255, 0.06);
    box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.12);
  }
  img {
    width: 100%;
    height: 100%;
    display: block;
  }
  .toggle {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    font-weight: 600;
    cursor: pointer;
  }
  .toggle input {
    width: 22px;
    height: 22px;
    accent-color: var(--accent);
  }
  .buttons {
    display: flex;
    gap: 10px;
  }
</style>
