import './style.css';
import { loadAllAssets, type LoadedAssets } from './assetLoader';
import { AudioManager } from './audioManager';
import { MainScene } from './game/mainScene';
import { SaveManager } from './saveManager';
import { GameOverScreen } from './screens/gameOverScreen';
import { ShopScreen } from './screens/shopScreen';
import { TitleScreen } from './screens/titleScreen';
import type { RoundResult, ScreenId } from './types';

const SPLASH_PATH = './assets/icons/splash.png';

interface MountableScreen {
  mount(): void;
  unmount(): void;
}

function createBootSplash(container: HTMLElement): {
  setProgress: (ratio: number) => void;
  destroy: () => void;
} {
  const root = document.createElement('div');
  root.className = 'ctg-screen screen screen-boot';
  root.style.cssText = [
    'position: relative',
    'width: 100%',
    'height: 100%',
    'overflow: hidden',
    'background-color: #1b3b6c',
    'font-family: "Cinzel", Georgia, serif',
    'user-select: none',
    '-webkit-user-select: none',
  ].join(';');

  const splashImg = document.createElement('img');
  splashImg.src = SPLASH_PATH;
  splashImg.alt = 'Catch the Glime';
  splashImg.draggable = false;
  splashImg.style.cssText = [
    'position: absolute',
    'inset: 0',
    'width: 100%',
    'height: 100%',
    'object-fit: cover',
    'object-position: center',
    'pointer-events: none',
  ].join(';');
  root.appendChild(splashImg);

  const footer = document.createElement('div');
  footer.style.cssText = [
    'position: absolute',
    'left: 0',
    'right: 0',
    'bottom: 0',
    'z-index: 1',
    'box-sizing: border-box',
    'padding: 16px calc(28px + env(safe-area-inset-right, 0px)) calc(32px + env(safe-area-inset-bottom, 0px)) calc(28px + env(safe-area-inset-left, 0px))',
    'display: flex',
    'flex-direction: column',
    'align-items: center',
    'gap: 8px',
  ].join(';');

  const label = document.createElement('div');
  label.textContent = 'LOADING...';
  label.style.cssText = [
    'color: #ffffff',
    'font-size: 14px',
    'font-weight: 700',
    'letter-spacing: 0.14em',
    'text-shadow: 1px 1px 3px rgba(0, 0, 0, 0.8)',
  ].join(';');
  footer.appendChild(label);

  const track = document.createElement('div');
  track.style.cssText = [
    'width: 100%',
    'max-width: 320px',
    'height: 6px',
    'border-radius: 999px',
    'background: rgba(0, 0, 0, 0.45)',
    'border: 1px solid rgba(255, 255, 255, 0.25)',
    'overflow: hidden',
  ].join(';');

  const fill = document.createElement('div');
  fill.style.cssText = [
    'width: 0%',
    'height: 100%',
    'border-radius: 999px',
    'background: linear-gradient(90deg, #56ccff, #ffe059)',
    'transition: width 0.12s ease-out',
  ].join(';');
  track.appendChild(fill);
  footer.appendChild(track);

  root.appendChild(footer);
  container.appendChild(root);

  return {
    setProgress(ratio: number): void {
      const clamped = Math.max(0, Math.min(1, ratio));
      fill.style.width = `${Math.round(clamped * 100)}%`;
    },
    destroy(): void {
      if (root.parentNode) {
        root.parentNode.removeChild(root);
      }
    },
  };
}

function bootstrap(): void {
  const appEl = document.getElementById('app');
  if (!appEl) {
    throw new Error('Root #app element not found.');
  }

  const saveManager = new SaveManager();

  const audio = new AudioManager();

  // Global first-pointer/keydown audio unlock for mobile Safari & Chrome autoplay rules
  const unlockAudio = (): void => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockAudio, { once: true, passive: true });
  window.addEventListener('keydown', unlockAudio, { once: true, passive: true });

  let loadedAssets: LoadedAssets | null = null;
  let currentScreen: MountableScreen | null = null;
  let activeMainScene: MainScene | null = null;

  const navigate = (screen: ScreenId, roundResult?: RoundResult): void => {
    if (currentScreen) {
      currentScreen.unmount();
      currentScreen = null;
    }
    activeMainScene = null;
    appEl.innerHTML = '';

    switch (screen) {
      case 'title': {
        const titleScreen = new TitleScreen(appEl, saveManager, audio, (next) => {
          navigate(next);
        });
        currentScreen = titleScreen;
        titleScreen.mount();
        break;
      }
      case 'shop': {
        const shopScreen = new ShopScreen(appEl, saveManager, audio, (next) => {
          navigate(next);
        });
        currentScreen = shopScreen;
        shopScreen.mount();
        break;
      }
      case 'main': {
        if (!loadedAssets) {
          return;
        }
        const mainScene = new MainScene(
          appEl,
          loadedAssets,
          saveManager,
          audio,
          (result: RoundResult) => {
            navigate('game_over', result);
          },
        );
        activeMainScene = mainScene;
        currentScreen = mainScene;
        mainScene.mount();
        break;
      }
      case 'game_over': {
        const safeResult: RoundResult = roundResult ?? {
          score: 0,
          taps: 0,
          isNewHighScore: false,
          cashAwarded: 0,
        };
        const gameOverScreen = new GameOverScreen(
          appEl,
          saveManager,
          audio,
          safeResult,
          (next) => {
            navigate(next);
          },
        );
        currentScreen = gameOverScreen;
        gameOverScreen.mount();
        break;
      }
    }
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      activeMainScene?.setPaused(true);
      saveManager.save();
    }
  });

  window.addEventListener('pagehide', () => {
    saveManager.save();
  });

  const splash = createBootSplash(appEl);

  void loadAllAssets((ratio) => {
    splash.setProgress(ratio);
  })
    .then((assets) => {
      loadedAssets = assets;
      splash.setProgress(1);
      splash.destroy();
      navigate('title');
    })
    .catch((err: unknown) => {
      console.error('Failed to preload assets:', err);
      loadedAssets = {
        images: new Map<string, HTMLImageElement>(),
        getImage(path: string): HTMLImageElement {
          const img = new Image();
          img.src = path;
          return img;
        },
      };
      splash.destroy();
      navigate('title');
    });
}

bootstrap();
