import { SKINS } from './balance';

export const ASSET_PATHS = {
  backgrounds: {
    title: './assets/backgrounds/bg_title.png',
    shop: './assets/backgrounds/bg_shop.png',
    gameOver: './assets/backgrounds/bg_game_over.png',
  },
  icons: {
    launcher: './assets/icons/launcher_icon_192.png',
    splash: './assets/icons/splash.png',
  },
  sprites: {
    playAreaOutline: './assets/sprites/play_area_outline.png',
    deadGlime: './assets/sprites/dead_glime.png',
    bombs: [
      './assets/sprites/bomb/bomb_00.png',
      './assets/sprites/bomb/bomb_01.png',
      './assets/sprites/bomb/bomb_02.png',
      './assets/sprites/bomb/bomb_03.png',
    ] as const,
    coin: {
      front: './assets/sprites/coin/coin_front.png',
      edge: './assets/sprites/coin/coin_edge.png',
      back: './assets/sprites/coin/coin_back.png',
    },
    ui: {
      btnStartGame: './assets/sprites/ui/btn_start_game.png',
      btnPlayAgain: './assets/sprites/ui/btn_play_again.png',
      bannerTimesUp: './assets/sprites/ui/banner_times_up.png',
      bannerShop: './assets/sprites/ui/banner_shop.png',
      btnShop: './assets/sprites/ui/btn_shop.png',
      btnPlay: './assets/sprites/ui/btn_play.png',
      btnPause: './assets/sprites/ui/btn_pause.png',
      btnBack: './assets/sprites/ui/btn_back.png',
      btnNext: './assets/sprites/ui/btn_next.png',
    },
    glimeOpen: SKINS.map((skin) => skin.openPath),
    glimeBlink: SKINS.map((skin) => skin.blinkPath),
  },
} as const;

export interface LoadedAssets {
  images: Map<string, HTMLImageElement>;
  getImage(path: string): HTMLImageElement;
}

function collectAllImagePaths(): string[] {
  const paths = new Set<string>([
    ASSET_PATHS.backgrounds.title,
    ASSET_PATHS.backgrounds.shop,
    ASSET_PATHS.backgrounds.gameOver,
    ASSET_PATHS.icons.launcher,
    ASSET_PATHS.icons.splash,
    ASSET_PATHS.sprites.playAreaOutline,
    ASSET_PATHS.sprites.deadGlime,
    ...ASSET_PATHS.sprites.bombs,
    ASSET_PATHS.sprites.coin.front,
    ASSET_PATHS.sprites.coin.edge,
    ASSET_PATHS.sprites.coin.back,
    ASSET_PATHS.sprites.ui.btnStartGame,
    ASSET_PATHS.sprites.ui.btnPlayAgain,
    ASSET_PATHS.sprites.ui.bannerTimesUp,
    ASSET_PATHS.sprites.ui.bannerShop,
    ASSET_PATHS.sprites.ui.btnShop,
    ASSET_PATHS.sprites.ui.btnPlay,
    ASSET_PATHS.sprites.ui.btnPause,
    ASSET_PATHS.sprites.ui.btnBack,
    ASSET_PATHS.sprites.ui.btnNext,
  ]);

  for (const skin of SKINS) {
    paths.add(skin.openPath);
    paths.add(skin.blinkPath);
  }

  return Array.from(paths);
}

function loadImage(path: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${path}`));
    img.src = path;
  });
}

async function loadCinzelFonts(): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) {
    return;
  }

  if (typeof FontFace !== 'undefined') {
    const fontDefs: Array<{ url: string; weight: string }> = [
      { url: './assets/fonts/cinzel_regular.ttf', weight: '400' },
      { url: './assets/fonts/cinzel_bold.ttf', weight: '700' },
    ];

    await Promise.all(
      fontDefs.map(async ({ url, weight }) => {
        try {
          const face = new FontFace('Cinzel', `url('${url}') format('truetype')`, {
            weight,
            style: 'normal',
          });
          const loaded = await face.load();
          document.fonts.add(loaded);
        } catch {
          // Fallback to CSS @font-face if FontFace API fails.
        }
      }),
    );
  }

  try {
    await document.fonts.ready;
  } catch {
    // Ignore font readiness errors.
  }
}

export async function loadAllAssets(
  onProgress?: (ratio: number) => void,
): Promise<LoadedAssets> {
  const paths = collectAllImagePaths();
  const images = new Map<string, HTMLImageElement>();
  const totalSteps = paths.length + 1;
  let completedSteps = 0;

  const reportProgress = (): void => {
    completedSteps += 1;
    onProgress?.(Math.min(1, completedSteps / totalSteps));
  };

  onProgress?.(0);

  await Promise.all([
    ...paths.map(async (path) => {
      const img = await loadImage(path);
      images.set(path, img);
      reportProgress();
    }),
    loadCinzelFonts().then(() => {
      reportProgress();
    }),
  ]);

  onProgress?.(1);

  return {
    images,
    getImage(path: string): HTMLImageElement {
      const exact = images.get(path);
      if (exact) {
        return exact;
      }
      const normalized = path.startsWith('./')
        ? path
        : `./${path.replace(/^\/+/, '')}`;
      const fallback = images.get(normalized);
      if (fallback) {
        return fallback;
      }
      throw new Error(`Asset not preloaded: ${path}`);
    },
  };
}
