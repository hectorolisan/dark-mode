# Dark Mode

Minimal Chrome and Brave extension that turns any website dark, with text that is easy to read.

- **Manifest V3** — a popup, a content script and a tiny service worker. No tracking.
- **CSS relative colors** — the browser computes every dark color, so there is no color library and no flash.
- **Vite** + **TypeScript** — build, no framework, no runtime dependencies.
- **Tailwind CSS 4** — design tokens of the popup, light/dark mode following the system.
- **Fontsource** — self-hosted fonts.
- **Vitest** — unit tests; **Oxlint** + **Prettier** — linting and formatting.
- **pnpm** — package manager.

![cover](./public/cover.webp)

## Usage

It is on for every site from the start. Click the icon of the extension to change it. It applies at once, without
reloading the page:

- **Modo oscuro** — turn it on or off everywhere.
- **The current site** — turn it on or off only there.

What changes and what does not:

| Part of the page                           | Result                                                           |
| :----------------------------------------- | :--------------------------------------------------------------- |
| Backgrounds and text                       | Dark backgrounds, light text; vivid colors keep their hue        |
| Borders, shadows, dark icons and logos     | Adapted only so they do not vanish or shine on a dark background |
| Photos, videos, maps and charts            | Untouched                                                        |
| Sites that are already dark, printed pages | Untouched                                                        |

### Known limits

- Text painted over a `<canvas>` or a video may lose contrast.
- A few dark logos loaded in unusual ways (`<use href>` to another file, pseudo-elements) stay dark.
- It cannot run on browser pages or the Chrome Web Store.

> Tested signed out on more than 50 sites with Chrome on Windows 11. Needs Chrome 140 or later.

### Permissions

| Permission | Why                                                                           |
| :--------- | :---------------------------------------------------------------------------- |
| All sites  | Change their colors, and read the stylesheets and logos kept on other domains |
| `storage`  | Remember the settings                                                         |

Those files are downloaded again from the same address the page uses, without cookies. Nothing is sent anywhere else.

## Installation

1. Download `dark-mode-vX.Y.Z.zip` from the [latest release](https://github.com/hectorolisan/dark-mode/releases/latest) and unzip it.
2. Open `chrome://extensions` (or `brave://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the unzipped folder.

## Project Structure

```
/
├── .github/workflows/
│   ├── ci.yml              # Lint, format, test and build
│   └── release.yml         # Zip + GitHub release on v* tags
├── public/
│   ├── content.css         # The dark formulas and the colors by default
│   ├── cover.webp
│   ├── icons/              # Extension icons (PNG only)
│   ├── manifest.json       # Extension manifest, holds the version
│   └── shadow.js           # Tells the content script about new shadow roots
├── src/
│   ├── background.ts       # Downloads stylesheets and images of other domains
│   ├── colors.ts           # Wraps each color so content.css can change it
│   ├── content.ts          # Entry: turns the page dark, or back
│   ├── detect.ts           # Finds out if a page is already dark
│   ├── main.ts             # Entry: fonts, styles and popup
│   ├── page.ts             # Finds every stylesheet and inline style, also new ones
│   ├── popup.ts            # Reads and saves the settings
│   ├── rules.ts            # Converts the declarations of each CSS rule
│   ├── settings.ts         # Settings and their defaults
│   ├── style.css           # Tailwind + design tokens
│   └── visuals.ts          # Dark logos, icons and text over photos
├── index.html              # Popup markup and credits
├── AGENTS.md
├── LICENSE
├── package.json
└── vite.config.ts
```

Tests live next to each file as `*.test.ts`.

## Available Scripts

| Command             | Action                                                    |
| :------------------ | :-------------------------------------------------------- |
| `pnpm install`      | Install all dependencies                                  |
| `pnpm dev`          | Serve the popup as a page at `localhost:5173`             |
| `pnpm build`        | Type-check and build the unpacked extension into `./dist` |
| `pnpm lint`         | Run Oxlint                                                |
| `pnpm format`       | Format with Prettier                                      |
| `pnpm format:check` | Check formatting                                          |
| `pnpm test`         | Run Vitest                                                |

> You can also use `npm` or `bun` if you prefer.

## Releasing

Bump `version` in `public/manifest.json`, commit, then push the matching tag (`v1.2.3`). The release workflow fails if they differ.

## License

[MIT](./LICENSE)

---

Developed by Héctor Olivares Sánchez.
Inspired by [Dark Reader](https://darkreader.org/).
