<script lang="ts">
  import { Tween } from 'svelte/motion';
  import { cubicOut } from 'svelte/easing';

  let {
    value,
    decimals = 0,
    prefix = '',
    suffix = '',
    grouping = true,
  }: { value: number; decimals?: number; prefix?: string; suffix?: string; grouping?: boolean } = $props();

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const tween = new Tween(0, { duration: reduced ? 0 : 1400, easing: cubicOut });

  // Counts up from zero each time the slide appears.
  $effect(() => {
    tween.set(value);
  });

  const shown = $derived(
    tween.current.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: grouping,
    }),
  );
</script>

<span aria-hidden="true">{prefix}{shown}{suffix}</span><span class="sr-only"
  >{prefix}{value.toLocaleString('en-US', { maximumFractionDigits: decimals, useGrouping: grouping })}{suffix}</span
>
