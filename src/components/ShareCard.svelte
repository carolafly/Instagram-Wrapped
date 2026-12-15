<script lang="ts">
  import { SHARE_KINDS, drawShareCard, type ShareKind } from '../lib/sharecard';
  import type { Stats } from '../lib/types';

  let { stats, onreplay }: { stats: Stats; onreplay: () => void } = $props();

  let hideNames = $state(true);
  let kind = $state<ShareKind>('summary');
  const kinds = $derived(SHARE_KINDS.filter((k) => k.available(stats)));
  const current = $derived(kinds.find((k) => k.id === kind) ?? kinds[0]);
  let url = $state<string | null>(null);
  let file = $state<File | null>(null);
  const canShareFiles = $derived(
    file !== null && typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file] }),
  );

  $effect(() => {
    let cancelled = false;
    let made: string | null = null;
    const hide = hideNames;
    const which = current.id;
    drawShareCard(stats, hide, which).then((canvas) =>
      canvas.toBlob((blob) => {
        if (cancelled || !blob) return;
        made = URL.createObjectURL(blob);
        url = made;
        file = new File([blob], fileName(which), { type: 'image/png' });
      }, 'image/png'),
    );
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  });

  const fileName = (k: ShareKind) => `gram-recap-${stats.year}${k === 'summary' ? '' : `-${k}`}.png`;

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
  <div class="kinds" role="radiogroup" aria-label="Which image" data-no-nav>
    {#each kinds as k (k.id)}
      <button role="radio" aria-checked={k.id === current.id} class:on={k.id === current.id} onclick={() => (kind = k.id)}>{k.label}</button>
    {/each}
  </div>
  <div class="preview">
    {#if url}
      <img src={url} alt="Your share image: {current.label}, {stats.year}" />
    {/if}
  </div>
  {#if url}
    <a class="save" href={url} download={fileName(current.id)}>Save image</a>
  {/if}
  <div class="quiet">
    {#if canShareFiles}<button onclick={share}>Share…</button>{/if}
    {#if current.names}
      <button onclick={() => (hideNames = !hideNames)} aria-pressed={!hideNames}>{hideNames ? 'Show names' : 'Hide names'}</button>
    {/if}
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
  .kinds {
    width: calc(100% + 16cqw);
    margin: 0 -8cqw;
    padding: 2px 8cqw;
    display: flex;
    gap: 8px;
    overflow-x: auto;
    scrollbar-width: none;
    touch-action: pan-x;
  }
  .kinds::-webkit-scrollbar {
    display: none;
  }
  .kinds button {
    flex-shrink: 0;
    min-height: 40px;
    padding: 0 16px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.22);
    background: rgba(13, 14, 11, 0.45);
    color: var(--ink);
    font-weight: 600;
    font-size: 15px;
    white-space: nowrap;
  }
  .kinds button.on {
    background: var(--accent);
    border-color: var(--accent);
    color: #0d0e0b;
  }
  .kinds button:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
  .preview {
    height: 52cqh;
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
    width: calc(52cqh * 9 / 16);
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
