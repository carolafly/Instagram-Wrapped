# Gram Recap

What have you been up to on Instagram this year? Drop in your Instagram data export and get a swipeable, story-style recap of your year: your #1 person, who you send reels to, your reply speed, your night-owl hours, your likes, comments, words and emoji, and your Instagram personality. At the end you get a shareable 9:16 image.

**[Open Gram Recap](https://carolafly.github.io/Instagram-Wrapped/)** · [Watch the demo](https://carolafly.github.io/Instagram-Wrapped/#demo) (made-up sample data)

[![Four slides from a sample recap: your #1 person, the hour you're most active, your Instagram personality, and the share image](docs/screenshots.jpg)](https://carolafly.github.io/Instagram-Wrapped/#demo)

<sub>The screenshots use generated sample data. The people and accounts in them are fictional.</sub>

Not affiliated with, endorsed by or connected to Instagram or Meta.

## Privacy

Your export never leaves your device.

- It's a static site with no server, no accounts, no cookies, no storage and no analytics.
- The zip is opened in your browser and only its JSON files are read, in a Web Worker in that tab. Photos and videos are never unpacked.
- The built site sets a Content-Security-Policy with `connect-src 'none'`, so the browser blocks every network request the page might try to make. Fonts are bundled, so nothing loads from third parties.
- Closing the tab, or pressing ✕, drops everything from memory.
- The share image is drawn on a canvas on your device. Friends' names are hidden on it by default.
- The one way out is a link you tap yourself: **Play** on the soundtrack slide opens a Spotify search for that song in a new tab, which tells Spotify the song's title and artist, and nothing else (no referrer). The export has no audio, so nothing plays inside the page.

You can check this yourself: load the page, turn on airplane mode, then use it. You can also read the code: parsing is in [`src/lib/parse`](src/lib/parse) and the stats are in [`src/lib/stats.ts`](src/lib/stats.ts).

## Getting your export

1. In Instagram, go to **Accounts Center → Your information and permissions → Download your information**.
2. Choose **Download or transfer information**, then your Instagram account and **All available information**.
3. Choose **Download to device** with **Date range: All time**, **Format: JSON** and **Media quality: Medium** or higher (preferably not Low).
4. When Meta emails you, download the zip and drop it on the page. You don't need to unzip it, and split exports (several zips) work too.

The recap shows last calendar year by default. You can switch to any other year in your export.

## Development

```sh
npm install
npm run dev      # local dev server
npm test         # parser and stats tests, using generated sample data
npm run check    # type check
npm run build    # production build in dist/, with the Content-Security-Policy
npm run preview  # serve the production build
```

**Try it with sample data** runs a generated, made-up export through the same code path, so you never need a real export to develop. A link ending in `#demo` starts the sample right away. `#demo/6` opens it paused on slide 6 (counting from 0), which is useful for screenshots. Please don't commit real exports. The `.gitignore` ignores `*.zip` and `instagram-*/` folders.

### How it's built

- [Vite](https://vite.dev), [Svelte 5](https://svelte.dev) and TypeScript.
- `src/lib/parse/source.ts` opens zips with [zip.js](https://gildas-lormeau.github.io/zip.js/), using its native build, which needs no WebAssembly. It reads entries in place, so multi-GB exports are fine.
- `src/lib/parse/extract.ts` finds files by name rather than by folder, because Meta moves folders between export versions. It reads both the older and newer (`label_values`) record shapes, and `encoding.ts` repairs Meta's double-encoded text (`cafÃ©` → `café`).
- `src/lib/stats.ts` computes the year's stats, and `src/lib/slides.ts` picks which slides to show. A slide with no data is skipped.
- `src/lib/sharecard.ts` draws the 1080×1920 share image.

### Deploying

Every push to `main` runs the checks and tests, then publishes `dist/` to GitHub Pages with `.github/workflows/deploy.yml`. One-time setup: in the repository, go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
