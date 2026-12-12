<script lang="ts">
  import Aura from './Aura.svelte';
  import { PALETTES } from '../lib/palettes';
  import { inputFromDataTransfer, inputFromFiles } from '../lib/drop';
  import type { ExportInput } from '../lib/types';

  let { onstart, error }: { onstart: (input: ExportInput) => void; error: string | null } = $props();

  let dragging = $state(false);
  let guideOpen = $state(false);
  let localError = $state<string | null>(null);
  const shownError = $derived(localError ?? error);

  function pick(list: FileList | null) {
    const input = list ? inputFromFiles([...list]) : null;
    if (input) onstart(input);
    else localError = 'That doesn’t look like an Instagram export. Choose the .zip file Meta sent you.';
  }

  async function drop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    if (!e.dataTransfer) return;
    const input = await inputFromDataTransfer(e.dataTransfer);
    if (input) onstart(input);
    else localError = 'That doesn’t look like an Instagram export. Drop the .zip file Meta sent you, or its unzipped folder.';
  }
</script>

<svelte:window
  ondragover={(e) => {
    e.preventDefault();
    dragging = true;
  }}
  ondragleave={(e) => {
    if (!e.relatedTarget) dragging = false;
  }}
  ondrop={drop}
/>

<main class="landing">
  <section class="hero">
    <Aura palette={PALETTES.lime} />
    <div class="hero-inner">
      <p class="brand">Gram Recap</p>
      <h1>Your year on Instagram, played back.</h1>
      <p class="lede">
        Drop in your Instagram data export and get a swipeable recap of your year: your people, your late nights, your
        double-taps. <strong>Everything is read inside your browser. Nothing is uploaded.</strong>
      </p>

      <label class="drop" class:dragging>
        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4" /><path d="M7 9l5-5 5 5" /><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" /></svg>
        <span class="drop-title">Choose your export (.zip)</span>
        <span class="drop-sub">or drop the zip, or its unzipped folder, anywhere on this page</span>
        <input class="sr-only" type="file" accept=".zip,application/zip" multiple onchange={(e) => pick(e.currentTarget.files)} />
      </label>

      {#if shownError}
        <p class="error" role="alert">{shownError}</p>
      {/if}

      <div class="actions">
        <button class="btn btn-ghost" onclick={() => onstart({ kind: 'sample' })}>Try with sample data</button>
        <label class="btn btn-ghost folder">
          Choose unzipped folder
          <input class="sr-only" type="file" webkitdirectory multiple onchange={(e) => pick(e.currentTarget.files)} />
        </label>
        <button
          class="btn btn-ghost"
          aria-expanded={guideOpen}
          aria-controls="export-guide"
          onclick={() => (guideOpen = !guideOpen)}
        >
          How to get your export
          <svg class="chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </div>

      <div id="export-guide" class="guide" hidden={!guideOpen}>
        <ol>
          <li>In the Instagram app, open your profile, then <b>Menu → Accounts Center → Your information and permissions → Download your information</b>.</li>
          <li>Choose <b>Download or transfer information</b>, pick your Instagram account, then <b>All available information</b> (or just the parts you want).</li>
          <li>Choose <b>Download to device</b>. Set <b>Date range: All time</b>, <b>Format: JSON</b> (HTML won’t work) and <b>Media quality: Low</b> to keep it small.</li>
          <li>Meta emails you when it’s ready, which can take a few hours or more. Download the zip and drop it here. You don’t need to unzip it.</li>
        </ol>
      </div>
    </div>
  </section>

  <section class="info">
    <div class="privacy">
      <h2>Your data stays on your device</h2>
      <ul>
        <li><b>Nothing is uploaded.</b> Your export is opened and counted by code running in this tab. There is no server and no account.</li>
        <li><b>The browser enforces it.</b> This site tells your browser to block every network request it might make, so even a bug couldn’t send your data anywhere.</li>
        <li><b>Nothing is kept.</b> No cookies, no storage, no analytics. Close the tab and it’s gone.</li>
        <li><b>Check for yourself.</b> Turn on airplane mode after this page loads: it still works. The code is open source.</li>
      </ul>
    </div>

    <footer>
      Not affiliated with, endorsed by or connected to Instagram or Meta.
      <a href="https://github.com/carolafly/Instagram-Wrapped" target="_blank" rel="noopener noreferrer">Source code</a>
    </footer>
  </section>
</main>

<style>
  .landing {
    min-height: 100dvh;
  }
  .hero {
    position: relative;
    container-type: inline-size;
    min-height: min(100dvh, 920px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 96px 20px 64px;
    overflow: hidden;
  }
  .hero-inner {
    position: relative;
    max-width: 600px;
    width: 100%;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 20px;
  }
  .brand {
    margin: 0;
    font-family: var(--display);
    font-size: 15px;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--lime);
  }
  h1 {
    margin: 0;
    font-family: var(--display);
    font-weight: 400;
    font-size: clamp(40px, 9vw, 72px);
    line-height: 0.98;
    letter-spacing: -0.01em;
    color: var(--lime);
    text-shadow: 0 0 40px color-mix(in srgb, var(--lime) 40%, transparent);
  }
  .lede {
    margin: 0;
    font-size: 18px;
    color: var(--ink);
    max-width: 520px;
  }
  .lede strong {
    color: var(--lime);
  }
  .drop {
    margin-top: 8px;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 28px 20px;
    border-radius: 24px;
    border: 2px dashed color-mix(in srgb, var(--lime) 70%, transparent);
    background: rgba(13, 14, 11, 0.55);
    backdrop-filter: blur(6px);
    color: var(--lime);
    cursor: pointer;
    transition: background 0.15s, transform 0.15s;
  }
  .drop:hover,
  .drop.dragging {
    background: rgba(212, 242, 107, 0.12);
  }
  .drop.dragging {
    transform: scale(1.02);
  }
  .drop:focus-within {
    outline: 2px solid var(--lime);
    outline-offset: 3px;
  }
  .drop-title {
    font-weight: 700;
    font-size: 19px;
    color: var(--ink);
  }
  .drop-sub {
    font-size: 14px;
    color: var(--muted);
  }
  /* Three matching pills in one row; stacked full width on phones. */
  .actions {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 10px;
  }
  @media (max-width: 600px) {
    .actions {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .actions .btn {
    width: 100%;
    padding: 0 14px;
    font-size: 15px;
    white-space: nowrap;
    background: rgba(13, 14, 11, 0.55);
    backdrop-filter: blur(6px);
    cursor: pointer;
  }
  .actions .btn:hover,
  .actions .btn[aria-expanded='true'] {
    background: rgba(212, 242, 107, 0.12);
    border-color: color-mix(in srgb, var(--lime) 55%, transparent);
  }
  .chevron {
    flex-shrink: 0;
    transition: transform 0.15s ease;
  }
  [aria-expanded='true'] .chevron {
    transform: rotate(180deg);
  }
  .folder:focus-within {
    outline: 2px solid var(--lime);
    outline-offset: 3px;
  }
  .error {
    margin: 0;
    padding: 12px 16px;
    border-radius: 14px;
    background: rgba(255, 90, 78, 0.16);
    border: 1px solid rgba(255, 90, 78, 0.5);
    color: #ffd2cd;
    font-size: 15px;
  }
  .info {
    max-width: 680px;
    margin: 0 auto;
    padding: 24px 20px 64px;
    display: flex;
    flex-direction: column;
    gap: 32px;
  }
  .guide {
    width: 100%;
    text-align: left;
    border: 1px solid rgba(255, 255, 255, 0.16);
    border-radius: 20px;
    padding: 6px 22px 16px;
    background: rgba(13, 14, 11, 0.55);
    backdrop-filter: blur(6px);
  }
  .guide[hidden] {
    display: none;
  }
  ol {
    margin: 12px 0 0;
    padding-left: 22px;
    display: flex;
    flex-direction: column;
    gap: 10px;
    color: var(--muted);
  }
  ol b {
    color: var(--ink);
  }
  h2 {
    margin: 0 0 12px;
    font-family: var(--display);
    font-weight: 400;
    font-size: 26px;
    color: var(--lime);
  }
  .privacy ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 12px;
    color: var(--muted);
  }
  .privacy b {
    color: var(--ink);
  }
  footer {
    font-size: 14px;
    color: var(--muted);
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    padding-top: 20px;
  }
</style>
