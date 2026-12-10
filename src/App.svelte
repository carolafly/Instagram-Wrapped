<script lang="ts">
  import Landing from './components/Landing.svelte';
  import Loading from './components/Loading.svelte';
  import Story from './components/Story.svelte';
  import { Recap } from './lib/client';
  import type { ExportInput, Stats } from './lib/types';

  type View = 'landing' | 'loading' | 'story';

  let view = $state<View>('landing');
  let error = $state<string | null>(null);
  let progress = $state({ done: 0, total: 0, label: '' });
  let years = $state<number[]>([]);
  let stats = $state<Stats | null>(null);
  let recap: Recap | null = null;

  async function start(input: ExportInput) {
    recap?.dispose();
    recap = new Recap();
    error = null;
    progress = { done: 0, total: 0, label: '' };
    view = 'loading';
    try {
      const loaded = await recap.load(input, (done, total, label) => (progress = { done, total, label }));
      years = loaded.years;
      stats = await recap.stats(loaded.defaultYear);
      view = 'story';
    } catch (e) {
      restart();
      error = e instanceof Error ? e.message : 'Something went wrong reading that file.';
    }
  }

  async function pickYear(year: number) {
    if (!recap) return;
    stats = await recap.stats(year);
  }

  /** Drops the worker, and with it every bit of the export held in memory. */
  function restart() {
    recap?.dispose();
    recap = null;
    stats = null;
    years = [];
    view = 'landing';
  }
</script>

{#if view === 'landing'}
  <Landing onstart={start} {error} />
{:else if view === 'loading'}
  <Loading {...progress} />
{:else if view === 'story' && stats}
  <Story {stats} {years} onyear={pickYear} onrestart={restart} />
{/if}
