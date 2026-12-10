<script lang="ts">
  import Aura from './Aura.svelte';
  import { PALETTES } from '../lib/palettes';

  let { done, total, label }: { done: number; total: number; label: string } = $props();
  const pct = $derived(total ? Math.round((done / total) * 100) : 0);
</script>

<main class="loading" style:--accent={PALETTES.cyan.accent}>
  <Aura palette={PALETTES.cyan} />
  <div class="inner" role="status" aria-live="polite">
    <p class="kicker">Reading your export</p>
    <p class="pct">{pct}%</p>
    <div class="bar" aria-hidden="true"><span style:width="{pct}%"></span></div>
    <p class="label">{total ? `${label}…` : 'Opening the file…'}</p>
    <p class="note">This happens on your device. Nothing is being uploaded.</p>
  </div>
</main>

<style>
  .loading {
    position: relative;
    container-type: inline-size;
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    overflow: hidden;
  }
  .inner {
    position: relative;
    width: min(440px, 100%);
    text-align: center;
  }
  .kicker {
    margin: 0;
    font-family: var(--display);
    font-size: 22px;
    color: var(--accent);
  }
  .pct {
    margin: 8px 0 20px;
    font-family: var(--display);
    font-size: clamp(88px, 26vw, 140px);
    line-height: 1;
    color: var(--accent);
    text-shadow: 0 0 40px color-mix(in srgb, var(--accent) 45%, transparent);
    font-variant-numeric: tabular-nums;
  }
  .bar {
    height: 8px;
    border-radius: 4px;
    background: rgba(255, 255, 255, 0.12);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    transition: width 0.2s;
  }
  .label {
    margin: 16px 0 0;
    font-weight: 600;
  }
  .note {
    margin: 32px 0 0;
    color: var(--muted);
    font-size: 15px;
  }
</style>
