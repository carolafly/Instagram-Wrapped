<script lang="ts">
  import { untrack } from 'svelte';
  import Aura from './Aura.svelte';
  import Count from './Count.svelte';
  import ShareCard from './ShareCard.svelte';
  import type { VibeSource } from '../lib/types';
  const SOURCE_LABEL: Record<VibeSource, string> = { saved: 'saved', searches: 'searched', reels: 'reels', instagram: 'Instagram' };
  import { PALETTES } from '../lib/palettes';
  import { buildSlides } from '../lib/slides';
  import { MONTHS, WEEKDAYS, duration, fmt, hourLabel } from '../lib/format';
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
      const len = 6 + (v / max) * 34;
      const a = ((h / 24) * 360 - 90) * (Math.PI / 180);
      const r0 = 58;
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

  const MONTH_LETTERS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
  /** Monday first, the way most people read a week. */
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

  const firstName = (name: string) => name.split(/\s+/)[0];
  /** "SM" from "Sofía Martínez" or "sofia.mtz". */
  function initials(name: string) {
    const parts = name.replace(/^@/, '').split(/[\s._-]+/).filter(Boolean);
    return ((parts[0]?.[0] ?? '?') + (parts[1]?.[0] ?? '')).toUpperCase();
  }
  function balanceQuip(sent: number, total: number) {
    const share = total ? sent / total : 0.5;
    if (share > 0.58) return 'You’re carrying this chat.';
    if (share < 0.42) return 'They’re carrying this chat.';
    return 'Dead even. Nobody’s carrying this chat.';
  }
  function swapQuip(ex: { name: string; sent: number; received: number }) {
    if (ex.received === 0) return `${firstName(ex.name)} hasn’t sent any back. Yet.`;
    const r = ex.sent / ex.received;
    if (r > 1.5) return 'You’re the supplier in this friendship.';
    if (r < 0.67) return `${firstName(ex.name)} keeps your feed stocked.`;
    return 'Your meme exchange is basically a trade agreement.';
  }
  function seasonQuip(month: number) {
    if (month >= 5 && month <= 7) return 'Summer you was busy.';
    if (month >= 2 && month <= 4) return 'Spring brought out the poster in you.';
    if (month >= 8 && month <= 10) return 'Autumn was your era.';
    return 'Cosy season, busy feed.';
  }
  /** Second, first, third: the podium order. */
  function podium(top: { name: string; count: number }[]) {
    const ranked = top.slice(0, 3).map((p, i) => ({ ...p, rank: i + 1 }));
    return [ranked[1], ranked[0], ranked[2]].filter(Boolean);
  }

  /** Two half-year calendars, one square per day, brighter = more likes. */
  const likeCal = $derived.by(() => {
    const days = stats.likes.days;
    const max = Math.max(1, ...days);
    const y = stats.year;
    const july = Math.round((Date.UTC(y, 6, 1) - Date.UTC(y, 0, 1)) / 86400000);
    return [
      { label: 'Jan–Jun', from: 0, to: july, start: new Date(y, 0, 1) },
      { label: 'Jul–Dec', from: july, to: days.length, start: new Date(y, 6, 1) },
    ].map((h) => {
      // Rows are weekdays, Monday first; pad the first column to the right weekday.
      const pad = (h.start.getDay() + 6) % 7;
      const cells: number[] = new Array(pad).fill(0);
      for (let i = h.from; i < h.to; i++) cells.push(days[i] ? 0.25 + 0.75 * Math.sqrt(days[i] / max) : 0.08);
      return { label: h.label, cols: Math.ceil(cells.length / 7), cells: cells.map((c, i) => (i < pad ? 0 : c)) };
    });
  });

  /** Words sized by use, biggest in the middle. */
  const cloud = $derived.by(() => {
    const ws = stats.words.words;
    const max = Math.max(1, ws[0]?.count ?? 1);
    const sized = ws.map((w, rank) => ({ ...w, rank, size: 5 + 7.5 * Math.pow(w.count / max, 0.8) }));
    const left = sized.filter((_, i) => i % 2 === 1).reverse();
    const right = sized.filter((_, i) => i % 2 === 0);
    return [...left, ...right];
  });

  /** Circle sizes for followers and following, by area. */
  const venn = $derived.by(() => {
    const { followers, following } = stats.circle;
    const big = Math.max(1, followers, following);
    const s = (n: number) => 0.72 + 0.28 * Math.sqrt(n / big);
    return { a: s(followers), b: s(following) };
  });

  /** One dot per advertiser, up to 400; past that each dot stands for several. */
  const adGrid = $derived.by(() => {
    const n = stats.ads.advertisers;
    const per = n > 400 ? Math.ceil(n / 400) : 1;
    const dots = Math.ceil(n / per);
    return { per, dots, cols: Math.min(24, Math.max(5, Math.ceil(Math.sqrt(dots * 1.6)))) };
  });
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
          <p class="handle">{stats.username ? `@${stats.username}` : 'Gram Recap'}</p>
          <p class="big year-big"><Count value={stats.year} grouping={false} /></p>
          <p class="lede">your year, played back</p>
          <button class="start" onclick={next}>
            Tap to start
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
          </button>
        {:else if slide.id === 'numbers'}
          <h2 class="kicker">Your year in numbers</h2>
          <p class="big small-big"><Count value={t.dmsSent} /></p>
          <p class="lede">messages sent</p>
          <div class="tiles">
            <div class="tile" style:animation-delay="100ms">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" /></svg>
              <span class="mid"><Count value={t.likes} /></span><span>likes</span>
            </div>
            <div class="tile" style:animation-delay="200ms">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
              <span class="mid"><Count value={t.comments} /></span><span>comments</span>
            </div>
            <div class="tile" style:animation-delay="300ms">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke-dasharray="4 3" /></svg>
              <span class="mid"><Count value={t.stories} /></span><span>stories</span>
            </div>
            <div class="tile" style:animation-delay="400ms">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" /></svg>
              <span class="mid"><Count value={t.posts + t.reels} /></span><span>posts &amp; reels</span>
            </div>
          </div>
        {:else if slide.id === 'person'}
          {@const p = stats.topPeople[0]}
          {@const peakMonth = p.months.indexOf(Math.max(...p.months))}
          <h2 class="kicker">Your #1 person</h2>
          <p class="name">{p.name}</p>
          <p class="big small-big"><Count value={p.count} /></p>
          <p class="lede">messages · about {rate(p.count)}</p>
          <div class="split" role="img" aria-label="You sent {fmt(p.sent)}, {p.name} sent {fmt(p.count - p.sent)}.">
            <div class="split-labels"><span>You {fmt(p.sent)}</span><span>{firstName(p.name)} {fmt(p.count - p.sent)}</span></div>
            <div class="split-bar">
              <i style:flex-grow={Math.max(1, p.sent)}></i><i class="other" style:flex-grow={Math.max(1, p.count - p.sent)}></i>
            </div>
          </div>
          <p class="note">{balanceQuip(p.sent, p.count)}</p>
          {#if p.count >= 12}
            <div class="chart" aria-hidden="true">
              <div class="bars12">
                {#each p.months as m, i}
                  <span style:height="{(m / Math.max(1, ...p.months)) * 100}%" class:peak={i === peakMonth}></span>
                {/each}
              </div>
              <div class="letters">{#each MONTH_LETTERS as l, i}<span class:peak={i === peakMonth}>{l}</span>{/each}</div>
            </div>
            <p class="sr-only">You talked most in {MONTHS[peakMonth]}.</p>
          {/if}
        {:else if slide.id === 'inner'}
          {@const max = Math.max(1, stats.topPeople[0].count)}
          <h2 class="kicker">Your inner circle</h2>
          <ol class="rank">
            {#each stats.topPeople as p, i}
              <li style:animation-delay="{i * 120}ms">
                <span class="fill" style:width="{(p.count / max) * 100}%"></span>
                <span class="pos">{i + 1}</span><span class="who">{p.name}</span><span class="n">{fmt(p.count)}</span>
              </li>
            {/each}
          </ol>
          <p class="note">Messages in {stats.year}, groups included</p>
        {:else if slide.id === 'shares'}
          {@const ex = stats.shares.exchange}
          <h2 class="kicker">Posts &amp; reels you sent</h2>
          <p class="big"><Count value={stats.shares.sent} /></p>
          <p class="lede">shared in DMs this year</p>
          {#if ex}
            <div class="swap" role="img" aria-label="You sent {fmt(ex.sent)} to {ex.name}; they sent {fmt(ex.received)} back.">
              <div class="person"><span class="avatar">You</span><span>you</span></div>
              <div class="arrows">
                <span class="cnt">{fmt(ex.sent)}</span>
                <svg viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M2 6h94M88 1l8 5-8 5" /></svg>
                <svg class="back" viewBox="0 0 100 12" preserveAspectRatio="none" aria-hidden="true"><path d="M98 6H4M12 1L4 6l8 5" /></svg>
                <span class="cnt">{fmt(ex.received)}</span>
              </div>
              <div class="person"><span class="avatar other">{initials(ex.name)}</span><span class="who">{firstName(ex.name)}</span></div>
            </div>
            <p class="note">{swapQuip(ex)}</p>
          {/if}
        {:else if slide.id === 'reply' && reply}
          <h2 class="kicker">Your typical reply time</h2>
          <p class="big"><Count value={reply.value} decimals={reply.decimals} /><span class="unit">{reply.unit}</span></p>
          <p class="body">
            {replyQuip}
            {#if stats.reply.fastest}You answer <b>{stats.reply.fastest.name}</b> fastest.{/if}
          </p>
        {:else if slide.id === 'clock'}
          <h2 class="kicker">When you’re on</h2>
          <div class="clock-wrap">
            <svg class="clock" viewBox="0 0 200 200" role="img" aria-label="Activity by hour of day. Busiest hour: {hourLabel(stats.clock.peakHour)}.">
              {#each clockBars as b}
                <line x1={b.x1} y1={b.y1} x2={b.x2} y2={b.y2} stroke-width="5.5" stroke-linecap="round" class:peak={b.peak} />
              {/each}
              <text x="100" y="54" class="tick">12a</text>
              <text x="100" y="154" class="tick">12p</text>
            </svg>
            <div class="clock-mid">
              <span class="clock-peak">{hourLabel(stats.clock.peakHour)}</span>
              <span>your hour</span>
            </div>
          </div>
          <p class="body"><b>{Math.round(stats.clock.nightShare * 100)}%</b> of your activity was between 10 pm and 5 am.</p>
          <div class="chart week" aria-label="Busiest day: {WEEKDAYS[stats.clock.busiestWeekday]}" role="img">
            <div class="bars12">
              {#each WEEK_ORDER as d}
                <span style:height="{(stats.clock.weekdays[d] / Math.max(1, ...stats.clock.weekdays)) * 100}%" class:peak={d === stats.clock.busiestWeekday}></span>
              {/each}
            </div>
            <div class="letters">{#each WEEK_ORDER as d}<span class:peak={d === stats.clock.busiestWeekday}>{WEEKDAYS[d].slice(0, 3)}</span>{/each}</div>
          </div>
        {:else if slide.id === 'likes'}
          {#if t.likes > 0}
            <h2 class="kicker">Posts you double-tapped</h2>
            <p class="big"><Count value={t.likes} /></p>
            <p class="lede">likes · about {rate(t.likes)}</p>
            <div class="cal" role="img" aria-label="Likes per day across {stats.year}. Brighter squares are busier days.">
              {#each likeCal as half}
                <span class="cal-label">{half.label}</span>
                <div class="cal-grid" style:grid-template-columns="repeat({half.cols}, minmax(0, 1fr))">
                  {#each half.cells as c}<i style:opacity={c}></i>{/each}
                </div>
              {/each}
            </div>
            {#if stats.likes.top}
              <p class="body">Most liked: <b>@{stats.likes.top.name}</b>, {fmt(stats.likes.top.count)} times.</p>
            {/if}
          {:else}
            <h2 class="kicker">Comments you left</h2>
            <p class="big"><Count value={t.comments} /></p>
          {/if}
          {#if t.comments > 0 && t.likes > 0}
            <div class="aside">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z" /></svg>
              <span>
                + <b>{fmt(t.comments)} comments</b>{#if stats.comments.top}, {fmt(stats.comments.top.count)} of them on @{stats.comments.top.name}{/if}
              </span>
            </div>
          {:else if stats.comments.top}
            <p class="body">Your favourite comment section: <b>@{stats.comments.top.name}</b>.</p>
          {/if}
        {:else if slide.id === 'storyCrush'}
          {@const crush = stats.storyCrush}
          <h2 class="kicker">Your story crush</h2>
          {#if crush.top.length}
            <p class="name huge">@{crush.top[0].name}</p>
            <p class="lede">{fmt(crush.top[0].count)} of your {fmt(crush.likes)} story likes</p>
            {#if crush.top.length > 1}
              <div class="podium">
                {#each podium(crush.top) as p}
                  <div class="pod pod-{p.rank}" style:animation-delay="{p.rank * 140}ms">
                    <span class="avatar">{initials(p.name)}</span>
                    <span class="pod-name">@{p.name}</span>
                    <span class="step"><b>{p.rank}</b><small>{fmt(p.count)}</small></span>
                  </div>
                {/each}
              </div>
            {/if}
          {:else if crush.topViewed}
            <p class="name huge">@{crush.topViewed.name}</p>
          {/if}
          {#if crush.topViewed && crush.viewed >= 20}
            <p class="note">
              Lately: {fmt(crush.viewed)} stories and reels in {fmt(crush.viewDays)} days, {fmt(crush.topViewed.count)} from @{crush.topViewed.name}.
            </p>
          {/if}
        {:else if slide.id === 'words'}
          <h2 class="kicker">Your words</h2>
          {#if stats.words.words.length}
            <p class="cloud" aria-label="Your most used words: {stats.words.words.map((w) => w.name).join(', ')}">
              {#each cloud as w, i}
                <span style:font-size="{w.size}cqw" class:alt={w.rank % 2 === 1} style:animation-delay="{w.rank * 90}ms" title="{w.name}: {fmt(w.count)}">{w.name}</span>
              {/each}
            </p>
            <p class="note">{stats.words.words.slice(0, 3).map((w) => `${w.name} ${fmt(w.count)}`).join(' · ')}</p>
          {/if}
          {#if stats.words.emoji.length}
            <ul class="emoji" aria-label="Your top emoji">
              {#each stats.words.emoji as e, i}
                <li style:animation-delay="{i * 120}ms"><span>{e.name}</span><small>{fmt(e.count)}</small></li>
              {/each}
            </ul>
          {/if}
        {:else if slide.id === 'made'}
          {@const made = [
            { n: t.stories, label: 'stories' },
            { n: t.posts, label: 'posts' },
            { n: t.reels, label: 'reels' },
          ].sort((a, b) => b.n - a.n)}
          <h2 class="kicker">What you shared</h2>
          <div class="grid three">
            {#each made as m}
              <div><span class="mid"><Count value={m.n} /></span><span>{m.label}</span></div>
            {/each}
          </div>
          {#if stats.made.bestMonth !== null}
            {@const best = stats.made.bestMonth}
            <div class="chart tall" aria-hidden="true">
              <div class="bars12">
                {#each stats.made.months as m, i}
                  <span style:height="{(m / Math.max(1, ...stats.made.months)) * 100}%" class:peak={i === best}>
                    {#if i === best}<em>{MONTHS[i]}</em>{/if}
                  </span>
                {/each}
              </div>
              <div class="letters">{#each MONTH_LETTERS as l, i}<span class:peak={i === best}>{l}</span>{/each}</div>
            </div>
            <p class="body">{seasonQuip(best)}</p>
            <p class="sr-only">Your busiest month was {MONTHS[best]}.</p>
          {/if}
        {:else if slide.id === 'saved'}
          {@const rp = stats.reposts}
          {@const maxKept = Math.max(1, t.saved, rp.total)}
          <h2 class="kicker">Your keepers</h2>
          <div class="keepers">
            {#if t.saved > 0}
              <div class="keep">
                <div class="stack">
                  {#each { length: Math.max(1, Math.round((3 * t.saved) / maxKept)) } as _, i}
                    <span class="card" style:--i={i}></span>
                  {/each}
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-6-4-6 4z" /></svg>
                </div>
                <span class="mid"><Count value={t.saved} /></span><span>saved</span>
              </div>
            {/if}
            {#if rp.total > 0}
              <div class="keep">
                <div class="stack quiet">
                  {#each { length: Math.max(1, Math.round((3 * rp.total) / maxKept)) } as _, i}
                    <span class="card" style:--i={i}></span>
                  {/each}
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V7a3 3 0 0 1 3-3h11l-3-3M20 15v2a3 3 0 0 1-3 3H6l3 3" /></svg>
                </div>
                <span class="mid white"><Count value={rp.total} /></span><span>reposted</span>
              </div>
            {/if}
          </div>
          {#if stats.saved.top && rp.top && rp.top.count > 1 && rp.top.name === stats.saved.top.name}
            <p class="body">Your favourite source for both: <b>@{stats.saved.top.name}</b></p>
          {:else if stats.saved.top}
            <p class="body">Mostly saved from <b>@{stats.saved.top.name}</b></p>
          {/if}
          {#if rp.theme}<span class="pill">Reposts: mostly {rp.theme}</span>{/if}
          {#if t.saved > 0}<p class="note">Did you ever go back to them?</p>{/if}
        {:else if slide.id === 'soundtrack'}
          {@const [first, ...more] = stats.soundtrack.songs}
          {@const rest = more.slice(0, 3)}
          <h2 class="kicker">Your soundtrack</h2>
          <!-- Plain links: nothing is sent anywhere unless you tap one. -->
          <a class="record" href={spotifySearch(first)} target="_blank" rel="noopener noreferrer" aria-label="Play {first.title} on Spotify (opens a new tab)">
            <span class="label-dot"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" /></svg></span>
          </a>
          <div class="featured">
            <p class="name">{first.title}</p>
            <p class="note">{first.artist ? `${first.artist} · ` : ''}your latest save</p>
          </div>
          {#if rest.length}
            <ol class="songs">
              {#each rest as song, i}
                <li style:animation-delay="{i * 110}ms">
                  <a class="play" href={spotifySearch(song)} target="_blank" rel="noopener noreferrer" aria-label="Play {song.title} on Spotify (opens a new tab)">
                    <svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
                  </a>
                  <span class="song">
                    <span class="title">{song.title}</span>
                    {#if song.artist}<span class="artist">{song.artist}</span>{/if}
                  </span>
                </li>
              {/each}
            </ol>
          {/if}
          <p class="note">
            {stats.soundtrack.total > rest.length + 1 ? `+${fmt(stats.soundtrack.total - rest.length - 1)} more · ` : ''}▶ opens Spotify in a new tab
          </p>
        {:else if slide.id === 'circle'}
          {@const c = stats.circle}
          {@const only = Math.max(0, c.followers - c.mutuals)}
          {@const back = Math.max(0, c.following - c.mutuals)}
          <h2 class="kicker">Your circle</h2>
          {#if c.newFollowers > 0}<p class="lede">+{fmt(c.newFollowers)} new followers in {stats.year}</p>{/if}
          <div class="venn" role="img" aria-label="{fmt(c.followers)} followers, {fmt(c.following)} following, {fmt(c.mutuals)} mutuals.">
            <span class="ring a" style:--s={venn.a}></span>
            <span class="ring b" style:--s={venn.b}></span>
            <span class="v v-a"><b>{fmt(only)}</b>only follow you</span>
            <span class="v v-m"><b>{fmt(c.mutuals)}</b>mutuals</span>
            <span class="v v-b"><b>{fmt(back)}</b>you follow</span>
          </div>
          <div class="venn-keys"><span class="ka">{fmt(c.followers)} followers</span><span class="kb">{fmt(c.following)} following</span></div>
          {#if c.followers > 0}
            <p class="body"><b>{Math.round((c.mutuals / c.followers) * 100)}%</b> of your followers are mutuals.</p>
          {/if}
        {:else if slide.id === 'vibe'}
          {@const shown = (['saved', 'searches', 'reels'] as const).filter((src) => stats.vibe.sources.includes(src))}
          <h2 class="kicker">Your vibe</h2>
          {#if stats.vibe.themes.length}
            {#if shown.length}
              <div class="legend">
                {#each shown as src}<span><i class="d d-{src}"></i>{SOURCE_LABEL[src]}</span>{/each}
              </div>
            {/if}
            <ul class="vibe">
              {#each stats.vibe.themes as theme, i}
                <li style:animation-delay="{i * 110}ms" style:font-size="{9.5 - i * 0.8}cqw">
                  <span class="theme">{theme.name}</span>
                  {#if shown.length}
                    <span class="dots" aria-label="Found in: {theme.from.map((f) => SOURCE_LABEL[f]).join(', ')}">
                      {#each shown as src}<i class="d d-{src}" class:off={!theme.from.includes(src)}></i>{/each}
                    </span>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
          {#if stats.vibe.notVibe.length}
            <div class="not-vibe">
              <span>Not your vibe</span>
              <p>{stats.vibe.notVibe.join(' · ')}</p>
            </div>
          {/if}
        {:else if slide.id === 'ads'}
          <h2 class="kicker">What advertisers know</h2>
          <p class="big small-big"><Count value={stats.ads.advertisers} /></p>
          <p class="lede">advertisers used your activity or info to show you ads</p>
          <div class="ad-dots" style:grid-template-columns="repeat({adGrid.cols}, minmax(0, 1fr))" aria-hidden="true">
            {#each { length: adGrid.dots } as _, i}<i style:animation-delay="{Math.min(i * 6, 900)}ms"></i>{/each}
          </div>
          <p class="note">{adGrid.per > 1 ? `One dot for every ${adGrid.per}.` : 'One dot each.'} You’ve never heard of most of them.</p>
        {:else if slide.id === 'archetype'}
          {@const a = stats.archetype}
          <h2 class="kicker">You are…</h2>
          <div class="badge" aria-hidden="true">
            <svg viewBox="0 0 150 150" class="burst"><path d="M75 4l15 18 23-4 4 23 20 12-11 21 11 21-20 12-4 23-23-4-15 18-15-18-23 4-4-23-20-12 11-21-11-21 20-12 4-23 23 4z" /></svg>
            <svg viewBox="0 0 24 24" class="glyph">
              {#if a.icon === 'chat'}<path d="M4 5h16v11H9l-5 4z" />
              {:else if a.icon === 'play'}<path d="M8 5v14l11-7z" />
              {:else if a.icon === 'eye'}<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
              {:else if a.icon === 'story'}<circle cx="12" cy="12" r="8" stroke-dasharray="4 3" />
              {:else if a.icon === 'bookmark'}<path d="M6 3h12v18l-6-4-6 4z" />
              {:else if a.icon === 'flame'}<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 3 3 5 1-2 1-6 1-9z" />
              {:else if a.icon === 'star'}<path d="M12 3l2.7 5.8 6.3.7-4.7 4.3 1.3 6.2L12 16.9 6.4 20l1.3-6.2L3 9.5l6.3-.7z" />
              {:else}<path d="M3 14c3-4 5-4 7 0s4 4 7 0 4-2 4-2" />{/if}
            </svg>
          </div>
          <p class="name huge persona">{#each a.name.split(' ') as word, i}{i ? ' ' : ''}<span class="nobr">{word}</span>{/each}</p>
          <p class="lede">{a.blurb}</p>
          {#if a.why.length}
            <div class="because">
              <span>Because</span>
              {#each a.why as w, i}
                <p style:animation-delay="{300 + i * 140}ms"><b>{w.value}</b>{w.label}</p>
              {/each}
            </div>
          {/if}
        {:else if slide.id === 'share'}
          <ShareCard {stats} onreplay={() => go(0)} />
        {/if}
      </div>
    {/key}

    <footer class="foot" aria-hidden="true">GRAM RECAP</footer>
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
  .grid {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 3.5cqh 4cqw;
  }
  .grid.three {
    grid-template-columns: repeat(3, minmax(0, 1fr));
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
    width: 36px;
    height: 36px;
    border-radius: 50%;
    border: 1.5px solid var(--accent);
    display: grid;
    place-items: center;
    color: var(--accent);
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
  .clock line {
    stroke: color-mix(in srgb, var(--accent) 50%, transparent);
  }
  .clock line.peak {
    stroke: #fff;
  }
  .clock .tick {
    fill: var(--muted);
    font-size: 11px;
    font-weight: 700;
    text-anchor: middle;
    font-family: var(--body);
  }
  .link {
    border: 0;
    background: none;
    color: var(--muted);
    font-weight: 600;
    text-decoration: underline;
    min-height: 44px;
  }


  /* ---- Shared pieces ---- */
  .lede {
    font-size: clamp(15px, 4.6cqw, 22px);
    font-weight: 600;
    line-height: 1.3;
    max-width: 30ch;
    text-wrap: balance;
    margin-top: -1cqh !important;
  }
  .note {
    font-size: clamp(14px, 3.8cqw, 17px);
    line-height: 1.4;
    color: var(--muted);
    max-width: 34ch;
    text-wrap: pretty;
  }
  .grid div {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: clamp(14px, 4cqw, 18px);
    font-weight: 600;
  }
  .mid.white {
    color: var(--ink);
    text-shadow: none;
  }
  .avatar {
    width: clamp(52px, 16cqw, 76px);
    aspect-ratio: 1;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--accent);
    color: #0d0e0b;
    font-family: var(--display);
    font-size: clamp(16px, 5.2cqw, 26px);
  }
  .avatar.other {
    background: color-mix(in srgb, var(--accent) 55%, #28e0c8);
  }
  .pill {
    padding: 6px 14px;
    border-radius: 999px;
    border: 1px solid color-mix(in srgb, var(--accent) 55%, transparent);
    background: color-mix(in srgb, var(--accent) 14%, rgba(13, 14, 11, 0.4));
    font-weight: 700;
    font-size: clamp(14px, 3.8cqw, 16px);
  }

  /* Bar strips: months, weekdays */
  .chart {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .bars12 {
    height: 8cqh;
    display: flex;
    align-items: flex-end;
    gap: 1.4cqw;
  }
  .chart.tall {
    margin-top: 3cqh;
  }
  .chart.tall .bars12 {
    height: 16cqh;
  }
  .chart.week .bars12 {
    height: 6.5cqh;
  }
  .bars12 span {
    position: relative;
    flex: 1;
    min-height: 3px;
    border-radius: 4px 4px 0 0;
    background: color-mix(in srgb, var(--accent) 40%, transparent);
    transform-origin: bottom;
    animation: grow 0.8s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .bars12 span.peak {
    background: var(--accent);
    box-shadow: 0 0 18px color-mix(in srgb, var(--accent) 55%, transparent);
  }
  .bars12 em {
    position: absolute;
    bottom: calc(100% + 6px);
    left: 50%;
    transform: translateX(-50%);
    font-style: normal;
    font-weight: 700;
    font-size: 14px;
    color: var(--accent);
    white-space: nowrap;
  }
  .letters {
    display: flex;
    gap: 1.4cqw;
    font-size: clamp(12px, 3.4cqw, 15px);
    color: var(--muted);
  }
  .letters span {
    flex: 1;
  }
  .letters .peak {
    color: var(--accent);
    font-weight: 700;
  }

  /* 1 Intro */
  .handle {
    font-family: var(--display);
    font-size: clamp(20px, 7cqw, 34px);
    color: var(--accent);
    overflow-wrap: anywhere;
  }
  .year-big {
    font-size: clamp(72px, 28cqw, 160px);
  }
  .start {
    margin-top: 5cqh !important;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 48px;
    padding: 0 26px;
    border-radius: 999px;
    border: 1.5px solid var(--accent);
    background: rgba(13, 14, 11, 0.35);
    color: var(--accent);
    font-weight: 700;
    font-size: 17px;
  }
  .start:hover {
    background: color-mix(in srgb, var(--accent) 16%, transparent);
  }

  /* 2 Year in numbers */
  .tiles {
    width: 100%;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2.6cqw;
    margin-top: 1.5cqh;
  }
  .tile {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 2cqh 4cqw;
    border-radius: 18px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.1);
    font-size: clamp(14px, 3.8cqw, 17px);
    color: var(--muted);
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .tile svg {
    width: 22px;
    height: 22px;
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linejoin: round;
    margin-bottom: 4px;
  }
  .tile .mid {
    color: var(--ink);
    text-shadow: none;
    font-size: clamp(26px, 8cqw, 44px);
  }

  /* 3 #1 person */
  .split {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 1cqh;
  }
  .split-labels {
    display: flex;
    justify-content: space-between;
    font-weight: 700;
    font-size: clamp(14px, 4cqw, 18px);
  }
  .split-bar {
    display: flex;
    gap: 3px;
    height: 14px;
  }
  .split-bar i {
    flex-basis: 0;
    border-radius: 7px 0 0 7px;
    background: var(--accent);
    animation: grow-x 0.9s cubic-bezier(0.2, 0.8, 0.2, 1) both;
    transform-origin: left;
  }
  .split-bar i.other {
    border-radius: 0 7px 7px 0;
    background: color-mix(in srgb, var(--accent) 45%, #ff3d6e);
    transform-origin: right;
  }

  /* 4 Inner circle */
  .rank li {
    position: relative;
    overflow: hidden;
  }
  .rank li > :not(.fill) {
    position: relative;
  }
  .fill {
    position: absolute;
    inset: 0 auto 0 0;
    background: color-mix(in srgb, var(--accent) 24%, transparent);
    transform-origin: left;
    animation: grow-x 0.9s 0.2s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }

  /* 5 Posts & reels sent */
  .swap {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 2cqw;
    margin-top: 2cqh;
  }
  .person {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    font-weight: 700;
    font-size: clamp(14px, 4cqw, 18px);
    max-width: 24cqw;
  }
  .person .who {
    max-width: 100%;
  }
  .arrows {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    margin-bottom: 4cqh;
  }
  .arrows svg {
    width: 100%;
    height: 12px;
    fill: none;
    stroke: var(--accent);
    stroke-width: 2.2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .arrows svg.back {
    stroke: color-mix(in srgb, var(--accent) 55%, #28e0c8);
  }
  .cnt {
    font-family: var(--display);
    font-size: clamp(18px, 6cqw, 30px);
  }

  /* 7 Clock */
  .clock-wrap {
    position: relative;
    width: min(76cqw, 38cqh);
    aspect-ratio: 1;
  }
  .clock {
    width: 100%;
    height: 100%;
  }
  .clock-mid {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-size: 14px;
    color: var(--muted);
  }
  .clock-peak {
    font-family: var(--display);
    font-size: clamp(26px, 9cqw, 48px);
    line-height: 1;
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 45%, transparent);
  }

  /* 8 Likes calendar */
  .cal {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 4px;
    text-align: left;
  }
  .cal-label {
    font-size: 14px;
    color: var(--muted);
  }
  .cal-label + .cal-grid + .cal-label {
    margin-top: 6px;
  }
  .cal-grid {
    display: grid;
    grid-template-rows: repeat(7, auto);
    grid-auto-flow: column;
    gap: 2px;
  }
  .cal-grid i {
    aspect-ratio: 1;
    border-radius: 2px;
    background: var(--accent);
  }
  .aside {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 1.4cqh 4cqw;
    border-radius: 14px;
    background: rgba(255, 255, 255, 0.06);
    border: 1px solid rgba(255, 255, 255, 0.1);
    font-size: clamp(14px, 4cqw, 17px);
    text-align: left;
  }
  .aside svg {
    flex-shrink: 0;
    width: 20px;
    height: 20px;
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linejoin: round;
  }
  .aside :global(b) {
    color: var(--accent);
  }

  /* 9 Story crush */
  .podium {
    width: 100%;
    display: flex;
    align-items: flex-end;
    gap: 2.4cqw;
    margin-top: 2cqh;
  }
  .pod {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    animation: rise 0.6s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .pod-name {
    max-width: 100%;
    font-weight: 700;
    font-size: clamp(13px, 3.6cqw, 16px);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .step {
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding-top: 1cqh;
    border-radius: 12px 12px 0 0;
    background: color-mix(in srgb, var(--accent) 26%, transparent);
  }
  .step b {
    font-family: var(--display);
    font-weight: 400;
    font-size: clamp(22px, 7cqw, 36px);
    line-height: 1;
    color: var(--accent);
  }
  .step small {
    font-size: 14px;
    color: var(--ink);
  }
  .pod-1 .step {
    height: 18cqh;
  }
  .pod-2 .step {
    height: 12cqh;
  }
  .pod-3 .step {
    height: 8cqh;
  }
  .pod-1 .avatar {
    width: clamp(64px, 19cqw, 92px);
    box-shadow: 0 0 24px color-mix(in srgb, var(--accent) 60%, transparent);
  }
  .pod-2 .avatar,
  .pod-3 .avatar {
    background: color-mix(in srgb, var(--accent) 60%, #7a9bff);
  }

  /* 11 Words */
  .cloud {
    width: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: center;
    gap: 0.4cqh 3cqw;
    line-height: 1;
  }
  .cloud span {
    font-family: var(--display);
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 35%, transparent);
    text-transform: lowercase;
    animation: pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  .cloud span.alt {
    color: var(--ink);
    text-shadow: none;
  }
  .emoji {
    list-style: none;
    padding: 1.6cqh 0 0;
    width: 100%;
    display: flex;
    justify-content: space-around;
    border-top: 1px solid rgba(255, 255, 255, 0.14);
  }
  .emoji li {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    animation: pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  .emoji li span {
    font-size: clamp(28px, 8.5cqw, 46px);
    line-height: 1.1;
  }
  .emoji small {
    font-size: 14px;
    color: var(--muted);
  }

  /* 12 Keepers */
  .keepers {
    width: 100%;
    display: flex;
    justify-content: center;
    gap: 5cqw;
  }
  .keep {
    flex: 0 1 42%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    font-weight: 600;
    font-size: clamp(14px, 4cqw, 18px);
  }
  .stack {
    position: relative;
    width: 100%;
    height: 22cqh;
    margin-bottom: 1.4cqh;
  }
  .stack .card {
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(var(--i) * 1.6cqh);
    height: 16cqh;
    border-radius: 14px;
    border: 1px solid rgba(255, 255, 255, 0.2);
    background: color-mix(in srgb, var(--accent) calc(14% + var(--i) * 8%), rgba(13, 14, 11, 0.55));
    transform: rotate(calc((var(--i) - 1) * 4deg));
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .stack.quiet .card {
    background: rgba(255, 255, 255, calc(0.08 + var(--i) * 0.04));
  }
  .stack svg {
    position: absolute;
    left: 50%;
    bottom: 5cqh;
    width: 34px;
    height: 34px;
    transform: translateX(-50%);
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .stack.quiet svg {
    stroke: var(--ink);
  }

  /* 13 Soundtrack */
  .record {
    position: relative;
    width: min(38cqw, 17cqh);
    aspect-ratio: 1;
    border-radius: 50%;
    display: grid;
    place-items: center;
    box-shadow: 0 0 40px color-mix(in srgb, var(--accent) 35%, transparent);
  }
  .record::before {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 50%;
    background:
      conic-gradient(from 0deg, transparent 0 20%, rgba(255, 255, 255, 0.07) 25%, transparent 30% 70%, rgba(255, 255, 255, 0.07) 75%, transparent 80%),
      repeating-radial-gradient(circle at center, #1b1c18 0 3px, #26271f 3px 5px);
    animation: spin 6s linear infinite;
  }
  .label-dot {
    position: relative;
    width: 34%;
    aspect-ratio: 1;
    border-radius: 50%;
    display: grid;
    place-items: center;
    background: var(--accent);
  }
  .label-dot svg {
    width: 38%;
    fill: #0d0e0b;
  }
  .record:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 4px;
  }
  .featured {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .featured .name {
    font-size: clamp(22px, 7cqw, 36px);
  }
  .songs li {
    padding: 1cqh 0;
    border: 0;
    border-bottom: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 0;
    background: none;
  }
  .songs li:last-child {
    border-bottom: 0;
  }

  /* 14 Circle */
  .venn {
    position: relative;
    width: 84cqw;
    height: min(52cqw, 30cqh);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-top: 1cqh;
  }
  .ring {
    flex-shrink: 0;
    height: calc(min(52cqw, 30cqh) * var(--s));
    aspect-ratio: 1;
    border-radius: 50%;
    animation: pop 0.7s cubic-bezier(0.3, 1.4, 0.5, 1) both;
  }
  .ring.a {
    border: 2px solid var(--accent);
    background: color-mix(in srgb, var(--accent) 18%, transparent);
  }
  .ring.b {
    margin-left: -26cqw;
    border: 2px solid #8aa6ff;
    background: rgba(79, 125, 255, 0.2);
    animation-delay: 0.15s;
  }
  .v {
    position: absolute;
    top: 50%;
    transform: translate(-50%, -50%);
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 22cqw;
    font-size: clamp(12px, 3.4cqw, 15px);
    line-height: 1.2;
    color: var(--ink);
  }
  .v b {
    font-family: var(--display);
    font-weight: 400;
    font-size: clamp(20px, 6.5cqw, 34px);
    line-height: 1.05;
  }
  .v-a {
    left: 22%;
  }
  .v-m {
    left: 50%;
  }
  .v-m b {
    font-size: clamp(28px, 9cqw, 48px);
    color: var(--accent);
    text-shadow: 0 0 0.35em color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .v-b {
    left: 78%;
  }
  .venn-keys {
    width: 78cqw;
    display: flex;
    justify-content: space-between;
    font-weight: 700;
    font-size: clamp(14px, 3.8cqw, 16px);
  }
  .ka {
    color: var(--accent);
  }
  .kb {
    color: #a9bcff;
  }

  /* 15 Vibe */
  .legend {
    display: flex;
    gap: 14px;
    font-size: 14px;
    color: var(--muted);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .d {
    display: inline-block;
    width: 11px;
    height: 11px;
    border-radius: 50%;
  }
  .d-saved {
    background: var(--accent);
  }
  .d-searches {
    background: #ff9be6;
  }
  .d-reels {
    background: #a4f0ff;
  }
  .d.off {
    background: transparent;
    box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.35);
  }
  .vibe {
    width: 100%;
    list-style: none;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 1.2cqh;
  }
  .vibe li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    text-align: left;
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .theme {
    font-family: var(--display);
    line-height: 1.05;
    color: var(--accent);
    overflow-wrap: anywhere;
  }
  .vibe li:nth-child(even) .theme {
    color: var(--ink);
  }
  .dots {
    display: flex;
    gap: 5px;
    flex-shrink: 0;
  }
  .not-vibe {
    width: 100%;
    padding-top: 1.6cqh;
    border-top: 1px solid rgba(255, 255, 255, 0.14);
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .not-vibe span {
    font-size: 14px;
    font-weight: 700;
    color: var(--muted);
  }
  .not-vibe p {
    margin: 0;
    font-family: var(--display);
    font-size: clamp(16px, 5cqw, 24px);
    color: var(--muted);
    text-decoration: line-through;
    text-decoration-color: color-mix(in srgb, var(--accent) 80%, transparent);
    text-decoration-thickness: 2px;
  }

  /* 16 Ads */
  .ad-dots {
    width: 100%;
    max-width: 40cqh;
    display: grid;
    gap: 4px;
  }
  .ad-dots i {
    aspect-ratio: 1;
    border-radius: 50%;
    background: var(--accent);
    opacity: 0.85;
    animation: pop 0.4s cubic-bezier(0.3, 1.6, 0.5, 1) both;
  }
  .ad-dots i:nth-child(3n) {
    opacity: 0.55;
  }
  .ad-dots i:nth-child(7n) {
    opacity: 1;
  }

  /* 17 Personality */
  .badge {
    position: relative;
    width: min(40cqw, 20cqh);
    aspect-ratio: 1;
    animation: pop 0.7s cubic-bezier(0.3, 1.4, 0.5, 1) both;
  }
  .burst {
    width: 100%;
    height: 100%;
    fill: var(--accent);
    animation: spin 40s linear infinite;
  }
  .glyph {
    position: absolute;
    inset: 31%;
    fill: none;
    stroke: #0d0e0b;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .name.huge.persona {
    font-size: clamp(30px, 10.5cqw, 62px);
  }
  .nobr {
    white-space: nowrap;
  }
  .because {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 8px;
    text-align: left;
  }
  .because > span {
    font-size: 14px;
    font-weight: 700;
    color: var(--muted);
  }
  .because p {
    margin: 0;
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding: 1.2cqh 4cqw;
    border-radius: 12px;
    background: rgba(255, 255, 255, 0.06);
    font-size: clamp(14px, 4cqw, 17px);
    animation: rise 0.5s cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .because b {
    flex-shrink: 0;
    min-width: 4.2em;
    font-family: var(--display);
    font-weight: 400;
    color: var(--accent);
  }

  .foot {
    position: relative;
    z-index: 1;
    padding: 0 6cqw max(3cqh, env(safe-area-inset-bottom));
    text-align: center;
    font-family: var(--display);
    font-size: 14px;
    letter-spacing: 0.12em;
    color: var(--muted);
    text-shadow: 0 1px 12px rgba(0, 0, 0, 0.6);
  }

  @keyframes grow-x {
    from {
      transform: scaleX(0);
    }
    to {
      transform: none;
    }
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .record::before,
    .burst {
      animation: none;
    }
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
