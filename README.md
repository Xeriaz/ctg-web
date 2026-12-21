# Catch The Glime (Web / GitHub Pages)

Browser and mobile-web remake of **Catch The Glime** built with **TypeScript + Vite + HTML5 Canvas 2D**, faithfully implementing the reverse-engineered `GAME_SPEC.md` mechanics, exact sprites, audio, and 12-skin progression while running effortlessly as a static site on **GitHub Pages**.

## Why TypeScript + Vite + HTML5 Canvas 2D (vs. Godot WebAssembly)?

- **Zero COOP/COEP header restrictions:** Godot 4 Web exports often rely on `SharedArrayBuffer` (or workarounds with extra audio/threading caveats), which require `Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` HTTP headers that **GitHub Pages cannot set natively**.
- **Instant cold load on mobile:** The entire compiled bundle is a tiny static HTML/JS/CSS payload plus the game's original sprites and audio—no 20–40 MB WASM runtime download or shader compilation stutter.
- **Native mobile touch & safe-area polish:** Direct Pointer Events (`pointerdown`) eliminate 300 ms tap delay and mouse/touch double-firing, while CSS `env(safe-area-inset-*)` and `100dvh` keep the `480 × 800` portrait stage crisp across notched phones and desktop browsers.
- **Fast deterministic testing:** Core simulation (`src/game/engine.ts`, entities, `src/saveManager.ts`) is 100% DOM-free and verified directly in Node with Vitest.

## Local Development, Testing & Build Commands

Run all commands from the `CTG-web/` directory:

```bash
cd "CTG-web"
npm install
```

| Command | Purpose |
|---|---|
| `npm run dev` | Start Vite local dev server with HMR |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm test` | Run automated Vitest suite (`vitest run`) |
| `npm run test:run` | Alias for `vitest run` |
| `npm run build` | Produce production static bundle in `dist/` (with relative `./` paths) |
| `npm run preview` | Serve the built `dist/` folder locally to verify production behavior |
| `npm run deploy` | Run typecheck, tests, build, and `scripts/deploy.sh` to update & push `prod` |

## Deploying to GitHub Pages

`vite.config.ts` sets `base: './'`, so every asset path in `dist/` is relative and works on **any** repository subpath (`https://<username>.github.io/<repo>/`) or custom domain without reconfiguration.

### Branch Model

- **`master`** — Source code, tests, Vite config, and deployment script.
- **`prod`** — Built static `dist/` output plus `.nojekyll`, served directly by GitHub Pages.

### One-Time GitHub Setup

1. Create an empty repository on GitHub and connect it from `CTG-web/`:
   ```bash
   git remote add origin <your-repo-url>
   git push -u origin master
   git push -u origin prod
   ```
2. In your GitHub repository, open **Settings → Pages → Build and deployment**.
3. Set **Source** to **Deploy from a branch**, then select **Branch: `prod`** and folder **`/ (root)`**, and save.

### Deploying Updates

Run from `CTG-web/` on the `master` branch:

```bash
npm run deploy
```

This runs `npm run typecheck`, `npm test`, `npm run build`, and `scripts/deploy.sh`, which packages `dist/` + `.nojekyll` in a temporary detached Git worktree, updates the local `prod` branch, and force-pushes it to `origin/prod`.

Useful overrides:
- Target a different deploy branch: `DEPLOY_BRANCH=gh-pages npm run deploy` (or `npm run deploy -- gh-pages`).
- Build and update the local `prod` branch without pushing: `SKIP_PUSH=1 npm run deploy`.

## Must Change Before Public Release

- **Trademarked Parody Skins (remove or replace artwork before any public release or hosting):**
  - Skin `9` — **Superglime** (`public/assets/sprites/glime/open_09_superglime.png`, `blink_09_superglime.png`)
  - Skin `10` — **Batglime** (`public/assets/sprites/glime/open_10_batglime.png`, `blink_10_batglime.png`)
  - Skin `11` — **Joker** (`public/assets/sprites/glime/open_11_joker.png`, `blink_11_joker.png`)
  - Note: Also review/stylize the winged Bat-Glime emblem on `public/assets/sprites/coin/coin_front.png` if avoiding any Batman silhouette resemblance.

## Manual Browser & Mobile Verification Checklist

Test via `npm run preview` on both desktop (wide viewport) and mobile (portrait / notched phone):

- [ ] **Boot Splash & Title Screen:**
  - [ ] Splash screen shows `splash.png` and loading bar, then transitions cleanly to the Title screen (`bg_title.png` full-bleed over `#1b3b6c`, centered portrait stage with dark `#0e1726` letterbox on wide desktop).
  - [ ] First tap/click unlocks Web Audio; `intro.ogg` loops smoothly and the top-right mute/unmute toggle works.
  - [ ] `HIGH SCORE`, `SHOP`, and `START GAME` are comfortably tappable inside safe areas.
- [ ] **Core Gameplay (`Main`):**
  - [ ] Sky-blue (`#0080FF`) play area framed by `play_area_outline.png`, crisp Cinzel HUD (`Score`, `Time left`, `Freeze`, `Pause` button >= 64×64 logical px).
  - [ ] Glime moves in 8 directions, jukes every `0.5s`, blinks (`1.0s` open / `0.5s` closed), and bounces off walls with `bounce.wav`.
  - [ ] Tapping Glime plays `blop.wav`, adds `10 × (skin_id + 1)` score, adds `+2s` time, speeds up Glime (`+15 px/s`), relocates inside the arena, and spawns a spinning bomb.
  - [ ] Tapping a bomb plays `boom.wav`, shows a white explosion burst, subtracts `25s` from the timer, and removes the bomb.
  - [ ] Bat-coin spawns every `15–30s` (`coin_spawn.wav`), spins smoothly for `5s`, and on tap (`coin_pickup.wav` + white ring + toast) triggers one of the 5 outcomes (`+50/+55… pts`, clear matching bomb variants, `+10s`, Glime ×0.5 speed, freeze bombs `10s` with `Freeze:` HUD).
  - [ ] Timer turns red below `10s`; Pause button (or `Escape` / switching browser tabs) opens the black `"Game Paused"` overlay, ducks music, and freezes simulation until resumed.
- [ ] **Time's Up & Game Over:**
  - [ ] Reaching `0s` plays `timeout.wav`, displays `TIME'S UP` for `1.2s`, then opens Game Over (`game_over.ogg`) with `dead_glime.png`, `SHOP`, `HIGH SCORE` (with gold `NEW!` badge when beaten), `SCORE`, `+CASH`, and `PLAY AGAIN`.
  - [ ] Cash is awarded once per round (never double-added).
- [ ] **Shop & Persistence (`localStorage`):**
  - [ ] `SHOP` plays `shop.ogg`, tiles `bg_shop.png`, and shows all 12 skins across 2 pages (`Back` / `Next` buttons + Back-to-Title / `Escape`).
  - [ ] Equipped skin renders its `blink` sprite; unequipped skins render `open`.
  - [ ] Buying an affordable skin deducts cash, unlocks & auto-equips it, and plays `coin_spawn.wav`; unaffordable skins display `"Not enough cash!"`.
  - [ ] Reloading the browser tab preserves `highscore`, `cash`, `gid`, and all owned skins (`ctg_savedata_v1`).
