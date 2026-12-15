<script lang="ts">
  import { untrack } from 'svelte';
  import Aura from './Aura.svelte';
  import Count from './Count.svelte';
  import ShareCard from './ShareCard.svelte';
  import type { VibeSource } from '../lib/types';
  const SOURCE_LABEL: Record<VibeSource, string> = { saved: 'saved', searches: 'searched', reels: 'reels', instagram: 'Instagram' };
  import { PALETTES } from '../lib/palettes';
  import { buildSlides } from '../lib/slides';
  import { MONTHS, WEEKDAYS, dateLabel, duration, fmt, hourLabel } from '../lib/format';
  import type { Stats } from '../lib/types';

  let {
    stats,
    years,
    onyear,
    onrestart,
    startAt = 0,
    autoplay = true,
  }: {
    stats: Stats;
    years: number[];
    onyear: (y: number) => void;
    onrestart: () => void;
    startAt?: number;
    autoplay?: boolean;
  } = $props();

  const DURATION = 8000;

  const slides = $derived(buildSlides(stats));
  let index = $state(untrack(() => startAt));
  let elapsed = $state(0);
  let paused = $state(untrack(() => !autoplay));
  let holding = $state(false);

  const slide = $derived(slides[Math.min(index, slides.length - 1)]);
  const palette = $derived(PALETTES[slide.palette]);
  const t = $derived(stats.totals);
  const isLast = $derived(index >= slides.length - 1);

  // A new year starts the story again.
  let shownYear = untrack(() => stats.year);
  $effect(() => {
    if (stats.year === shownYear) return;
    shownYear = stats.year;
    index = 0;
    elapsed = 0;
  });

  function go(to: number) {
    index = Math.max(0, Math.min(slides.length - 1, to));
    elapsed = 0;
  }
  const next = () => go(index + 1);
  const prev = () => go(index - 1);

  // Auto-advance, like stories. Paused while held, when toggled, or on the last slide.
  $effect(() => {
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!paused && !holding && !isLast && !document.hidden) {
        elapsed += dt;
        if (elapsed >= DURATION) next();
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  });

  // Tap the left third to go back, anywhere else to go on; swipe works too.
  let start: { x: number; y: number; time: number } | null = null;
  const interactive = (el: EventTarget | null) =>
    el instanceof Element && el.closest('button, a, select, input, label, [data-no-nav]');

  function down(e: PointerEvent) {
    if (interactive(e.target)) return;
    start = { x: e.clientX, y: e.clientY, time: performance.now() };
    holding = true;
  }
  function up(e: PointerEvent) {
    holding = false;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const held = performance.now() - start.time;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    start = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return dx < 0 ? next() : prev();
    if (held < 350 && Math.abs(dx) < 12 && Math.abs(dy) < 12) {
      if (e.clientX - rect.left < rect.width * 0.3) prev();
      else next();
    }
  }

  function key(e: KeyboardEvent) {
    if (interactive(e.target) && e.key !== 'Escape') return;
    if (e.key === 'ArrowRight' || e.key === 'PageDown') next();
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') prev();
    else if (e.key === ' ') {
      e.preventDefault();
      paused = !paused;
    } else return;
  }

  // Night-owl clock geometry
  const clockBars = $derived.by(() => {
    const max = Math.max(1, ...stats.clock.hours);
    return stats.clock.hours.map((v, h) => {
      const len = 8 + (v / max) * 44;
      const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
      const r0 = 46;
      return {
        x1: 100 + Math.cos(a) * r0,
        y1: 100 + Math.sin(a) * r0,
        x2: 100 + Math.cos(a) * (r0 + len),
        y2: 100 + Math.sin(a) * (r0 + len),
        peak: h === stats.clock.peakHour,
      };
    });
  });

  const reply = $derived(stats.reply.medianMinutes !== null ? duration(stats.reply.medianMinutes) : null);
  const replyQuip = $derived(
    stats.reply.medianMinutes === null
      ? ''
      : stats.reply.medianMinutes < 2
        ? 'Basically instant. Do you ever put your phone down?'
        : stats.reply.medianMinutes < 15
          ? 'Quick, but not desperate. Respect.'
          : stats.reply.medianMinutes < 120
            ? 'You get there. Eventually.'
            : 'Left on read is a lifestyle.',
  );
  /** A Spotify search for the song. The export has no audio or links, only title and artist. */
  function spotifySearch(song: { title: string; artist?: string }) {
    return `https://open.spotify.com/search/${encodeURIComponent([song.title, song.artist].filter(Boolean).join(' '))}`;
  }
  /** "22 a day", or "3 a week" when it's less than daily. */
  function rate(n: number) {
    const days = stats.year === new Date().getFullYear() ? Math.max(1, dayOfYear()) : 365;
    const daily = n / days;
    if (daily >= 1) return `${fmt(daily, daily < 10 ? 1 : 0).replace(/\.0$/, '')} a day`;
    return `${fmt(daily * 7, 1).replace(/\.0$/, '')} a week`;
  }
  function dayOfYear() {
    const now = new Date();
    return Math.ceil((now.getTime() - new Date(now.getFullYear(), 0, 1).getTime()) / 86400000);
  }
</script>

<svelte:window onkeydown={key} />

<main class="stage" style:--accent={palette.accent}>
  <button class="side side-prev" onclick={prev} disabled={index === 0} aria-label="Previous slide">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
  </button>

  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <section
    class="frame"
    aria-roledescription="carousel"
    aria-label="Your {stats.year} recap"
    onpointerdown={down}
    onpointerup={up}
    onpointercancel={() => {
      holding = false;
      start = null;
    }}
  >
    {#key `${stats.year}-${index}`}
      <Aura {palette} />
    {/key}

    <header class="top">
      <div class="bars" aria-hidden="true">
        {#each slides as s, i (s.id)}
          <span><i style:width={i < index ? '100%' : i === index ? `${Math.min(100, (elapsed / DURATION) * 100)}%` : '0%'}></i></span>
        {/each}
      </div>
      <div class="controls">
        <label class="year">
          <span class="sr-only">Year</span>
          <select value={stats.year} onchange={(e) => onyear(Number(e.currentTarget.value))}>
            {#each years as y}
              <option value={y}>{y}</option>
            {/each}
          </select>
        </label>
        <span class="spacer"></span>
        <button class="icon" onclick={() => (paused = !paused)} aria-label={paused ? 'Play' : 'Pause'} aria-pressed={paused}>
          {#if paused}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" /></svg>
          {:else}
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="5" y="4" width="5" height="16" rx="1" /><rect x="14" y="4" width="5" height="16" rx="1" /></svg>
          {/if}
        </button>
        <button class="icon" onclick={onrestart} aria-label="Close and forget this export">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
    </header>

    {#key `${stats.year}-${slide.id}`}
      <div class="slide" role="group" aria-roledescription="slide" aria-label="{index + 1} of {slides.length}: {slide.label}" aria-live="polite">
        {#if slide.id === 'intro'}
          <p class="kicker">{stats.username ? `@${stats.username}` : 'Gram Recap'}</p>
          <p class="big"><Count value={stats.year} grouping={false} /></p>
          <p class="body">Your year on Instagram, played back: your people, your late nights, your double-taps.</p>
          <p class="hint">Tap to start</p>
        {:else if slide.id === 'numbers'}
          <h2 class="kicker">Your year in numbers</h2>
          <div class="grid">
            <div><span class="mid"><Count value={t.dmsSent} /></span><span>messages sent</span></div>
            <div><span class="mid"><Count value={t.likes} /></span><span>likes given</span></div>
            <div><span class="mid"><Count value={t.comments} /></span><span>comments</span></div>
            <div><span class="mid"><Count value={t.stories} /></span><span>stories</span></div>
            <div><span class="mid"><Count value={t.posts} /></span><span>posts</span></div>
            <div><span class="mid"><Count value={t.reels} /></span><span>reels</span></div>
          </div>
        {:else if slide.id === 'person'}
          {@const p = stats.topPeople[0]}
          <h2 class="kicker">Your #1 person</h2>
          <p class="name">{p.name}</p>
          <p class="big small-big"><Count value={p.count} /></p>
          <p class="body">
            messages between you this year. That’s <b>{rate(p.count)}</b>. You sent {fmt(p.sent)}, they sent {fmt(p.count - p.sent)}.
          </p>
        {:else if slide.id === 'inner'}
          <h2 class="kicker">Your inner circle</h2>
          <ol class="rank">
            {#each stats.topPeople as p, i}
              <li style:animation-delay="{i * 120}ms">
                <span class="pos">{i + 1}</span><span class="who">{p.name}</span><span class="n">{fmt(p.count)}</span>
              </li>
            {/each}
          </ol>
          <p class="body muted">Messages exchanged in {stats.year}, groups included.</p>
        {:else if slide.id === 'shares'}
          <h2 class="kicker">Posts &amp; reels you sent</h2>
          <p class="big"><Count value={stats.shares.sent} /></p>
          <p class="body">
            {#if stats.shares.topTo}Most went to <b>{stats.shares.topTo.name}</b> ({fmt(stats.shares.topTo.count)}).{/if}
            {#if stats.shares.topFrom}<b>{stats.shares.topFrom.name}</b> sent you the most back ({fmt(stats.shares.topFrom.count)}).{/if}
          </p>
        {:else if slide.id === 'reply' && reply}
          <h2 class="kicker">Your typical reply time</h2>
          <p class="big"><Count value={reply.value} decimals={reply.decimals} /><span class="unit">{reply.unit}</span></p>
          <p class="body">
            {replyQuip}
            {#if stats.reply.fastest}You answer <b>{stats.reply.fastest.name}</b> fastest.{/if}
          </p>
        {:else if slide.id === 'clock'}
          <h2 class="kicker">When you’re on</h2>
          <svg class="clock" viewBox="0 0 200 200" role="img" aria-label="Activity by hour of day. Busiest hour: {hourLabel(stats.clock.peakHour)}.">
            {#each clockBars as b}
              <line x1={b.x1} y1={b.y1} x2={b.x2} y2={b.y2} stroke-width="5" stroke-linecap="round" class:peak={b.peak} />
            {/each}
            <text x="100" y="69" class="tick">12a</text>
            <text x="100" y="139" class="tick">12p</text>
            <text x="133" y="104" class="tick">6a</text>
            <text x="67" y="104" class="tick">6p</text>
          </svg>
          <p class="big small-big">{hourLabel(stats.clock.peakHour)}</p>
          <p class="body">
            is your hour. <b>{Math.round(stats.clock.nightShare * 100)}%</b> of your activity happened between 10 pm and 5 am. Busiest day of the week:
            <b>{WEEKDAYS[stats.clock.busiestWeekday]}</b>.
          </p>
        {:else if slide.id === 'likes'}
          <h2 class="kicker">Posts you double-tapped</h2>
          <p class="big"><Count value={t.likes} /></p>
          <p class="body">
            That’s <b>{rate(t.likes)}</b>.
            {#if stats.likes.top}You liked <b>@{stats.likes.top.name}</b> the most: {fmt(stats.likes.top.count)} times. At this point, just say it.{/if}
          </p>
        {:else if slide.id === 'storyCrush'}
          {@const crush = stats.storyCrush}
          <h2 class="kicker">Your story crush</h2>
          {#if crush.top.length}
            <p class="name huge">@{crush.top[0].name}</p>
            <p class="body">
              You liked <b>{fmt(crush.top[0].count)}</b> of their stories, out of <b>{fmt(crush.likes)}</b> story likes in
              {stats.year}.
              {#if crush.top.length > 1}Runners-up: {crush.top.slice(1).map((p) => `@${p.name}`).join(' and ')}.{/if}
            </p>
          {:else if crush.topViewed}
            <p class="name huge">@{crush.topViewed.name}</p>
          {/if}
          {#if crush.topViewed && crush.viewed >= 20}
            <p class="body muted small">
              Lately: you watched <b>{fmt(crush.viewed)}</b> stories and reels in {fmt(crush.viewDays)} days, {fmt(
                crush.topViewed.count,
              )} of them from @{crush.topViewed.name}. Instagram only keeps about a month of these.
            </p>
          {/if}
        {:else if slide.id === 'comments'}
          <h2 class="kicker">Comments you left</h2>
          <p class="big"><Count value={t.comments} /></p>
          <p class="body">
            {#if stats.comments.top}Your favourite comment section: <b>@{stats.comments.top.name}</b> ({fmt(stats.comments.top.count)}).{/if}
          </p>
        {:else if slide.id === 'words'}
          <h2 class="kicker">Your words</h2>
          {#if stats.words.emoji.length}
            <p class="emoji" aria-label="Your top emoji">
              {#each stats.words.emoji as e, i}<span style:animation-delay="{i * 120}ms">{e.name}</span>{/each}
            </p>
            <p class="body">Your top emoji, used <b>{fmt(stats.words.emoji[0].count)}</b> times.</p>
          {/if}
          {#if stats.words.words.length}
            <ol class="rank words">
              {#each stats.words.words as w, i}
                <li style:animation-delay="{i * 120}ms"><span class="pos">{i + 1}</span><span class="who">{w.name}</span><span class="n">{fmt(w.count)}</span></li>
              {/each}
            </ol>
          {/if}
        {:else if slide.id === 'made'}
          <h2 class="kicker">What you shared</h2>
          <div class="grid three">
            <div><span class="mid"><Count value={t.posts} /></span><span>posts</span></div>
            <div><span class="mid"><Count value={t.stories} /></span><span>stories</span></div>
            <div><span class="mid"><Count value={t.reels} /></span><span>reels</span></div>
          </div>
          {#if stats.made.bestMonth !== null}
            <div class="months" aria-hidden="true">
              {#each stats.made.months as m, i}
                <span style:height="{(m / Math.max(1, ...stats.made.months)) * 100}%" class:peak={i === stats.made.bestMonth}></span>
              {/each}
            </div>
            <p class="body">Your busiest month: <b>{MONTHS[stats.made.bestMonth]}</b>.</p>
          {/if}
        {:else if slide.id === 'reposts'}
          <h2 class="kicker">Reposted</h2>
          <p class="big"><Count value={stats.reposts.total} /></p>
          <p class="body">
            posts you passed on to your followers.
            {#if stats.reposts.top && stats.reposts.top.count > 1}Your favourite source: <b>@{stats.reposts.top.name}</b>
              ({fmt(stats.reposts.top.count)}).{/if}
            {#if stats.reposts.theme}Mostly <b>{stats.reposts.theme}</b>.{/if}
          </p>
        {:else if slide.id === 'saved'}
          <h2 class="kicker">Saved for later</h2>
          <p class="big"><Count value={t.saved} /></p>
          <p class="body">
            posts saved.
            {#if stats.saved.top}Mostly from <b>@{stats.saved.top.name}</b> ({fmt(stats.saved.top.count)}).{/if} Did you ever go back to them?
          </p>
        {:else if slide.id === 'soundtrack'}
          <h2 class="kicker">Your soundtrack</h2>
          <p class="body muted">Songs you saved in {stats.year}</p>
          <ol class="songs">
            {#each stats.soundtrack.songs as song, i}
              <li style:animation-delay="{i * 120}ms">
                <span class="song">
                  <span class="title">{song.title}</span>
                  {#if song.artist}<span class="artist">{song.artist}</span>{/if}
                </span>
                <!-- A plain link: nothing is sent anywhere unless you tap it. -->
                <a
                  class="play"
                  href={spotifySearch(song)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Play {song.title} on Spotify (opens a new tab)"
                >
                  <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true"><path d="M7 5l12 7-12 7z" fill="currentColor" /></svg>
                  Play
                </a>
              </li>
            {/each}
          </ol>
          <p class="body muted small">
            {stats.soundtrack.total > stats.soundtrack.songs.length
              ? `And ${fmt(stats.soundtrack.total - stats.soundtrack.songs.length)} more. `
              : ''}Play opens the song on Spotify in a new tab; only then does its name leave this page.
          </p>
        {:else if slide.id === 'circle'}
          <h2 class="kicker">Your circle</h2>
          <p class="big"><Count value={stats.circle.newFollowers} prefix="+" /></p>
          <p class="body">
            new followers in {stats.year}. You followed <b>{fmt(stats.circle.newFollowing)}</b> new accounts, and <b>{fmt(stats.circle.mutuals)}</b>
            of the people you follow follow you back.
          </p>
        {:else if slide.id === 'vibe'}
          <h2 class="kicker">Your vibe</h2>
          {#if stats.vibe.themes.length}
            <p class="body muted">What keeps showing up</p>
            <ul class="vibe">
              {#each stats.vibe.themes as theme, i}
                <li style:animation-delay="{i * 110}ms">
                  {theme.name}
                  <span class="from">{theme.from.map((f) => SOURCE_LABEL[f]).join(' · ')}</span>
                </li>
              {/each}
            </ul>
          {/if}
          {#if stats.vibe.notVibe.length}
            <p class="body muted">Not your vibe</p>
            <ul class="not-vibe">
              {#each stats.vibe.notVibe as name}<li>{name}</li>{/each}
            </ul>
          {/if}
          <p class="body muted small">From your saved collections, searches and the reels you asked to see more of.</p>
        {:else if slide.id === 'ads'}
          <h2 class="kicker">What advertisers know</h2>
          <p class="big"><Count value={stats.ads.advertisers} /></p>
          <p class="body">advertisers have used your activity or information to show you ads.</p>
        {:else if slide.id === 'archetype'}
          <h2 class="kicker">Your Instagram personality</h2>
          <p class="name huge">{stats.archetype.name}</p>
          <p class="body">{stats.archetype.blurb}</p>
          {#if stats.archetype.tags.length}
            <ul class="chips">
              {#each stats.archetype.tags as tag}<li>{tag}</li>{/each}
            </ul>
          {/if}
        {:else if slide.id === 'share'}
          <h2 class="kicker">That was your {stats.year}</h2>
          <ShareCard {stats} />
          <button class="link" onclick={() => go(0)}>Watch again</button>
        {/if}
      </div>
    {/key}

    <footer class="foot" aria-hidden="true">
      <span class="dot"></span>
      <span>GRAM RECAP</span>
    </footer>
  </section>

  <button class="side side-next" onclick={next} disabled={isLast} aria-label="Next slide">
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
  </button>
</main>

<style>
  .stage {
    min-height: 100dvh;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 20px;
    background: #050604;
  }
  .frame {
    position: relative;
    width: 100vw;
    height: 100dvh;
    overflow: hidden;
    container-type: size;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  @media (min-width: 600px) {
    .frame {
      height: min(calc(100dvh - 48px), 920px);
      width: calc(min(calc(100dvh - 48px), 920px) * 9 / 16);
      border-radius: 28px;
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.6);
    }
  }
  .side {
    display: none;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: rgba(255, 255, 255, 0.06);
    color: var(--ink);
    align-items: center;
    justify-content: center;
  }
  .side:disabled {
    opacity: 0.3;
    cursor: default;
  }
  @media (min-width: 600px) {
    .side {
      display: inline-flex;
    }
  }

  .top {
    position: relative;
    z-index: 2;
    padding: max(12px, env(safe-area-inset-top)) 14px 0;
  }
  .bars {
    display: flex;
    gap: 4px;
  }
  .bars span {
    flex: 1;
    height: 3px;
    border-radius: 2px;
    background: rgba(255, 255, 255, 0.25);
    overflow: hidden;
  }
  .bars i {
    display: block;
    height: 100%;
    background: #fff;
  }
  .controls {
    display: flex;
    align-items: center;
    gap: 4px;
    margin-top: 8px;
  }
  .spacer {
    flex: 1;
  }
  .year select {
    appearance: none;
    min-height: 40px;
    padding: 0 30px 0 14px;
    border-radius: 999px;
    border: 1px solid rgba(255, 255, 255, 0.25);
    background: rgba(13, 14, 11, 0.45)
      url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")
      no-repeat right 12px center;
    font-weight: 700;
    cursor: pointer;
  }
  .year option {
    background: #1a1b17;
  }
  .icon {
    width: 44px;
    height: 44px;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: #fff;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .icon:hover {
    background: rgba(255, 255, 255, 0.1);
  }

  .slide {
    position: relative;
    z-index: 1;
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: safe center;
    gap: 2.4cqh;
    padding: 2cqh 8cqw;
    min-height: 0;
    text-align: center;
    animation: rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .slide > :global(*) {
    margin: 0;
  }
  .kicker {
    font-family: var(--display);
    font-weight: 400;
    font-size: clamp(20px, 7cqw, 36px);
    line-height: 1.05;
    color: var(--accent);
    text-wrap: balance;
    text-shadow: 0 2px 18px rgba(0, 0, 0, 0.55);
  }
  .big {
    font-family: var(--display);
    font-size: clamp(56px, 22cqw, 128px);
    line-height: 0.95;
    letter-spacing: -0.01em;
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 50%, transparent);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .small-big {
    font-size: clamp(44px, 16cqw, 96px);
  }
  .unit {
    font-size: 0.4em;
    margin-left: 0.15em;
  }
  .name {
    font-family: var(--display);
    font-size: clamp(30px, 11cqw, 64px);
    line-height: 1;
    color: #fff;
    text-wrap: balance;
    overflow-wrap: anywhere;
  }
  .name.huge {
    font-size: clamp(36px, 13cqw, 76px);
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .body {
    font-size: clamp(15px, 4.6cqw, 22px);
    line-height: 1.4;
    max-width: 32ch;
    text-wrap: pretty;
  }
  .body :global(b) {
    color: var(--accent);
  }
  .muted {
    color: var(--muted);
  }
  .hint {
    margin-top: 4cqh !important;
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
    animation: pulse 2.4s ease-in-out infinite;
  }
  .grid {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 3.5cqh 4cqw;
  }
  .grid.three {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .grid div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: clamp(13px, 4cqw, 18px);
    font-weight: 600;
  }
  .mid {
    font-family: var(--display);
    font-size: clamp(30px, 10.5cqw, 60px);
    line-height: 1;
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 40%, transparent);
  }
  .songs {
    width: 100%;
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1.2cqh;
  }
  .songs li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 1.2cqh 3.5cqw 1.2cqh 4cqw;
    border-radius: 16px;
    background: rgba(13, 14, 11, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.1);
    text-align: left;
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .songs li:first-child {
    background: color-mix(in srgb, var(--accent) 18%, rgba(13, 14, 11, 0.5));
    border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .song {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .song .title {
    font-weight: 700;
    font-size: clamp(15px, 4.4cqw, 20px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .song .artist {
    color: var(--muted);
    font-size: clamp(13px, 3.6cqw, 16px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .play {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding: 0 14px;
    border-radius: 999px;
    background: var(--accent);
    color: #0d0e0b;
    font-weight: 700;
    font-size: 14px;
    text-decoration: none;
  }
  .play:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
  .rank {
    width: 100%;
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1.4cqh;
  }
  .rank li {
    display: grid;
    grid-template-columns: 2.2em 1fr auto;
    align-items: baseline;
    gap: 10px;
    padding: 1.4cqh 4cqw;
    border-radius: 16px;
    background: rgba(13, 14, 11, 0.5);
    border: 1px solid rgba(255, 255, 255, 0.1);
    font-size: clamp(15px, 4.6cqw, 21px);
    text-align: left;
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .rank li:first-child {
    background: color-mix(in srgb, var(--accent) 18%, rgba(13, 14, 11, 0.5));
    border-color: color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .pos {
    font-family: var(--display);
    color: var(--accent);
  }
  .who {
    font-weight: 700;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .n {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
  }
  .rank.words .who {
    text-transform: lowercase;
  }
  .emoji {
    font-size: clamp(28px, 9.5cqw, 54px);
    line-height: 1.1;
    display: flex;
    align-items: center;
    gap: 2cqw;
  }
  .emoji span {
    animation: pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  .emoji span:first-child {
    font-size: 1.4em;
  }
  .clock {
    width: min(64cqw, 34cqh);
  }
  .clock line {
    stroke: color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .clock line.peak {
    stroke: #fff;
  }
  .clock .tick {
    fill: var(--muted);
    font-size: 10px;
    font-weight: 700;
    text-anchor: middle;
    font-family: var(--body);
  }
  .months {
    width: 100%;
    height: 12cqh;
    display: flex;
    align-items: flex-end;
    gap: 1.4cqw;
  }
  .months span {
    flex: 1;
    min-height: 3px;
    border-radius: 4px 4px 0 0;
    background: color-mix(in srgb, var(--accent) 45%, transparent);
    transform-origin: bottom;
    animation: grow 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .months span.peak {
    background: var(--accent);
  }
  /* Topics as a stack of big words, alternating accent and white. */
  .vibe {
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.6cqh;
  }
  .vibe li {
    font-family: var(--display);
    font-size: clamp(24px, 8.5cqw, 46px);
    line-height: 1.05;
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 40%, transparent);
    overflow-wrap: anywhere;
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .vibe li:nth-child(even) {
    color: #fff;
    text-shadow: none;
  }
  .vibe .from {
    display: block;
    font-family: var(--body);
    font-size: clamp(11px, 3cqw, 13px);
    color: var(--muted);
    text-shadow: none;
    letter-spacing: 0.02em;
  }
  .not-vibe {
    list-style: none;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px 14px;
  }
  .not-vibe li {
    font-family: var(--display);
    font-size: clamp(16px, 5cqw, 24px);
    color: var(--muted);
    text-decoration: line-through;
    text-decoration-color: var(--accent);
  }
  .small {
    font-size: clamp(13px, 3.6cqw, 16px);
  }
  .chips {
    list-style: none;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 8px;
  }
  .chips li {
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--accent) 60%, transparent);
    color: var(--accent);
    font-weight: 700;
    font-size: clamp(13px, 3.8cqw, 16px);
    background: rgba(13, 14, 11, 0.4);
  }
  .link {
    border: 0;
    background: none;
    color: var(--muted);
    font-weight: 600;
    text-decoration: underline;
    min-height: 44px;
  }

  .foot {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 6cqw max(4cqh, env(safe-area-inset-bottom));
    font-family: var(--display);
    font-size: clamp(12px, 4cqw, 18px);
    color: var(--ink);
    text-shadow: 0 1px 12px rgba(0, 0, 0, 0.6);
  }
  .dot {
    width: clamp(20px, 6cqw, 32px);
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(circle, var(--bg) 0 32%, var(--accent) 34%);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(18px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes pop {
    from {
      opacity: 0;
      transform: scale(0.4);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
  @keyframes grow {
    from {
      transform: scaleY(0);
    }
    to {
      transform: none;
    }
  }
  @keyframes pulse {
    50% {
      opacity: 0.45;
    }
  }
</style>
