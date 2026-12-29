# AGENTS.md

This file provides guidance to coding agents when working with code in this repository.

## Project

**Dark Mode** is a Manifest V3 extension for Chrome and Brave: it turns any website dark by changing the colors of its
CSS. Vite + TypeScript + Tailwind CSS 4, no framework, no runtime dependencies. All visible content is in Spanish.

## Commands

pnpm is the package manager (`pnpm-lock.yaml` is committed; npm/bun also work).

- `pnpm dev` — serves the popup as a normal page at localhost:5173 (layout only, there is no `chrome` API there)
- `pnpm build` — type-check + unpacked extension in `./dist` (load it from `chrome://extensions`)
- `pnpm lint` — Oxlint
- `pnpm format` / `pnpm format:check` — Prettier
- `pnpm test` — Vitest, node environment by default; DOM tests opt into jsdom with `// @vitest-environment jsdom`

CI: `.github/workflows/ci.yml` runs lint, format check, tests and build on PRs and `main`. Actions are pinned to a SHA.
No Dependabot: dependencies are updated by hand. `pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` (no package
published less than a day ago).

Release: bump `version` in `public/manifest.json` (its only home, `package.json` has none), then push the tag
`v<version>`. `.github/workflows/release.yml` checks that both match and publishes the zip.

## Architecture

`page.ts` finds every stylesheet, shadow root and inline style; `rules.ts` rewrites each color in place as
`oklab(from <color> var(--dkm-text, l a b))` (`colors.ts`). The formulas live in `public/content.css`, under
`html[data-dark-mode="on"]`. The popup only writes to `chrome.storage.sync`; `content.ts` listens to it.

- **One attribute switches everything**: without `data-dark-mode="on"` the variables do not exist and the fallback
  `l a b` gives back the original color. Turning it off, detecting dark pages and printing rely on it, so every
  conversion must have a neutral fallback.
- **To change how it looks, edit the formulas** in `public/content.css`, not the scripts.
- **oklab, not oklch**: Chrome drops the hue of nearly gray colors and they turn reddish.
- **States**: `loading` hides the page on a dark canvas (1 s at most), `waiting` shows the original page while a slow
  stylesheet arrives, then `on` or `off`. Never show a half converted page: light text on a light block cannot be read.
- **Stylesheets of other origins** cannot be edited: `darkCopy()` writes a `<style data-dark-mode-copy>` right after the
  `<link>`. It has every color declaration, also `transparent`, because it may be there to undo another rule.
- **Lost shorthands**: Chrome forgets `background: var(--x)` when a later longhand overrides a part of it. `annotate()`
  parses the text again to recover it.
- **`detect.ts` runs with the original colors** (`withOriginalColors`), with the transitions off. It forces a style
  recalculation: do not call it on every change.
- **`visuals.ts` covers what colors cannot solve**, only for what is on the screen. Photos are never changed.
- **Two builds**: content scripts cannot use imports, so `vite build --mode content` packs that one in a single file.
- **Page data is untrusted**: `background.ts` only downloads http(s) stylesheets and images, checks their type and size,
  and never sends cookies. Text from a page is never used as HTML.
- **Permissions**: `src/manifest.test.ts` enforces them.
- **CSP**: no inline scripts or styles and no `data:` URLs on extension pages (hence `assetsInlineLimit: 0`).
- **Body font**: Chrome injects its own unlayered `body` font on extension pages, so ours is set outside `@layer`.
- **Icons**: PNG only, black rounded square like the other extensions. Chrome does not accept SVG or WebP.
- **Design tokens**: same system as `color-picker`, in `src/style.css`. Light/dark follows `prefers-color-scheme`. Use
  the tokens, not hardcoded colors.
- **After changing the engine, look at real sites**: unit tests cannot see a page. Try at least Wikipedia, GitHub,
  YouTube, Stripe, Notion, Booking, a newspaper, and an already dark one such as Spotify.

## Conventions

- Conventional Commits, in English, lowercase, no body.
- Features go in a `feat/<slug>` branch with a pull request; everything else goes straight to `main`.
- Code, comments and docs in English.
