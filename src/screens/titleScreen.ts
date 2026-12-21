import type { AudioManager } from '../audioManager';
import type { SaveManager } from '../saveManager';
import type { ScreenId } from '../types';

const BG_TITLE_PATH = './assets/backgrounds/bg_title.png';
const BTN_SHOP_PATH = './assets/sprites/ui/btn_shop.png';
const BTN_START_PATH = './assets/sprites/ui/btn_start_game.png';

const SPEAKER_ON_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const SPEAKER_OFF_SVG = `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" fill="currentColor"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;

function applyPressFeedback(btn: HTMLButtonElement): () => void {
  const onDown = (): void => {
    if (!btn.disabled) {
      btn.style.filter = 'brightness(0.84)';
      btn.style.transform = 'scale(0.96)';
    }
  };
  const onUp = (): void => {
    btn.style.filter = '';
    btn.style.transform = '';
  };
  btn.addEventListener('pointerdown', onDown);
  btn.addEventListener('pointerup', onUp);
  btn.addEventListener('pointerleave', onUp);
  btn.addEventListener('pointercancel', onUp);
  return () => {
    btn.removeEventListener('pointerdown', onDown);
    btn.removeEventListener('pointerup', onUp);
    btn.removeEventListener('pointerleave', onUp);
    btn.removeEventListener('pointercancel', onUp);
  };
}

export class TitleScreen {
  private root: HTMLDivElement | null = null;
  private highScoreEl: HTMLDivElement | null = null;
  private muteBtn: HTMLButtonElement | null = null;
  private cleanups: Array<() => void> = [];

  constructor(
    private readonly container: HTMLElement,
    private readonly saveManager: SaveManager,
    private readonly audio: AudioManager,
    private readonly onNavigate: (screen: ScreenId) => void,
  ) {}

  public mount(): void {
    this.unmount();

    const root = document.createElement('div');
    root.className = 'ctg-screen screen screen-title';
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

    const bgImg = document.createElement('img');
    bgImg.src = BG_TITLE_PATH;
    bgImg.alt = '';
    bgImg.draggable = false;
    bgImg.setAttribute('aria-hidden', 'true');
    bgImg.style.cssText = [
      'position: absolute',
      'inset: 0',
      'width: 100%',
      'height: 100%',
      'object-fit: cover',
      'object-position: center',
      'pointer-events: none',
    ].join(';');
    root.appendChild(bgImg);

    const safeLayer = document.createElement('div');
    safeLayer.style.cssText = [
      'position: relative',
      'z-index: 1',
      'width: 100%',
      'height: 100%',
      'box-sizing: border-box',
      'padding: calc(16px + env(safe-area-inset-top, 0px)) calc(16px + env(safe-area-inset-right, 0px)) calc(18px + env(safe-area-inset-bottom, 0px)) calc(16px + env(safe-area-inset-left, 0px))',
      'display: flex',
      'flex-direction: column',
      'justify-content: space-between',
    ].join(';');

    // Top safe-area bar with subtle mute/unmute toggle
    const topBar = document.createElement('div');
    topBar.style.cssText = [
      'display: flex',
      'justify-content: flex-end',
      'align-items: center',
      'width: 100%',
    ].join(';');

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'ctg-btn';
    muteBtn.style.cssText = [
      'width: 48px',
      'height: 48px',
      'min-width: 48px',
      'min-height: 48px',
      'border-radius: 50%',
      'border: 1.5px solid rgba(255, 255, 255, 0.35)',
      'background: rgba(10, 22, 44, 0.55)',
      'color: #ffffff',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'cursor: pointer',
      'padding: 0',
      'backdrop-filter: blur(4px)',
      '-webkit-backdrop-filter: blur(4px)',
      'transition: transform 0.08s ease, filter 0.08s ease, background 0.15s ease',
      'touch-action: manipulation',
    ].join(';');
    this.muteBtn = muteBtn;
    this.updateMuteButton();

    const onMuteClick = (): void => {
      this.audio.unlock();
      const nextMuted = !this.audio.isMuted();
      this.audio.setMuted(nextMuted);
      this.updateMuteButton();
      if (!nextMuted) {
        this.audio.playSfx('click');
      }
    };
    muteBtn.addEventListener('click', onMuteClick);
    this.cleanups.push(() => muteBtn.removeEventListener('click', onMuteClick));
    this.cleanups.push(applyPressFeedback(muteBtn));
    topBar.appendChild(muteBtn);
    safeLayer.appendChild(topBar);

    // Bottom safe-area block matching original Start screen
    const bottomBlock = document.createElement('div');
    bottomBlock.style.cssText = [
      'display: flex',
      'flex-direction: column',
      'gap: 12px',
      'width: 100%',
      'align-items: center',
    ].join(';');

    const topRow = document.createElement('div');
    topRow.style.cssText = [
      'display: flex',
      'align-items: center',
      'justify-content: space-between',
      'gap: 12px',
      'width: 100%',
      'max-width: 416px',
    ].join(';');

    const highScoreEl = document.createElement('div');
    highScoreEl.style.cssText = [
      'flex: 1 1 auto',
      'min-width: 0',
      'color: #ffffff',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(21px, 4.6vw)',
      'line-height: 1.2',
      'letter-spacing: 0.03em',
      'text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.78)',
      'white-space: nowrap',
      'overflow: hidden',
      'text-overflow: ellipsis',
    ].join(';');
    this.highScoreEl = highScoreEl;
    this.refreshHighScore();
    topRow.appendChild(highScoreEl);

    const shopBtn = document.createElement('button');
    shopBtn.type = 'button';
    shopBtn.className = 'ctg-img-btn';
    shopBtn.setAttribute('aria-label', 'Shop');
    shopBtn.style.cssText = [
      'flex: 0 0 auto',
      'min-width: 96px',
      'min-height: 64px',
      'width: 96px',
      'height: 64px',
      'padding: 8px 4px',
      'border: none',
      'background: transparent',
      'cursor: pointer',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'transition: transform 0.08s ease, filter 0.08s ease',
      'touch-action: manipulation',
    ].join(';');

    const shopImg = document.createElement('img');
    shopImg.src = BTN_SHOP_PATH;
    shopImg.alt = 'SHOP';
    shopImg.draggable = false;
    shopImg.style.cssText = [
      'width: 100%',
      'height: 100%',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    shopBtn.appendChild(shopImg);

    const onShopClick = (): void => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.onNavigate('shop');
    };
    shopBtn.addEventListener('click', onShopClick);
    this.cleanups.push(() => shopBtn.removeEventListener('click', onShopClick));
    this.cleanups.push(applyPressFeedback(shopBtn));
    topRow.appendChild(shopBtn);

    bottomBlock.appendChild(topRow);

    const startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'ctg-img-btn';
    startBtn.setAttribute('aria-label', 'Start Game');
    startBtn.style.cssText = [
      'width: 100%',
      'max-width: 416px',
      'min-height: 64px',
      'aspect-ratio: 416 / 84',
      'padding: 0',
      'border: none',
      'background: transparent',
      'cursor: pointer',
      'display: flex',
      'align-items: center',
      'justify-content: center',
      'transition: transform 0.08s ease, filter 0.08s ease',
      'touch-action: manipulation',
    ].join(';');

    const startImg = document.createElement('img');
    startImg.src = BTN_START_PATH;
    startImg.alt = 'START GAME';
    startImg.draggable = false;
    startImg.style.cssText = [
      'width: 100%',
      'height: 100%',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    startBtn.appendChild(startImg);

    const onStartClick = (): void => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.onNavigate('main');
    };
    startBtn.addEventListener('click', onStartClick);
    this.cleanups.push(() => startBtn.removeEventListener('click', onStartClick));
    this.cleanups.push(applyPressFeedback(startBtn));
    bottomBlock.appendChild(startBtn);

    safeLayer.appendChild(bottomBlock);
    root.appendChild(safeLayer);

    this.container.appendChild(root);
    this.root = root;

    const unsub = this.saveManager.subscribe(() => {
      this.refreshHighScore();
    });
    if (typeof unsub === 'function') {
      this.cleanups.push(unsub);
    }

    this.audio.playMusic('intro');
  }

  public unmount(): void {
    for (const cleanup of this.cleanups) {
      cleanup();
    }
    this.cleanups = [];
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.highScoreEl = null;
    this.muteBtn = null;
  }

  private refreshHighScore(): void {
    if (this.highScoreEl) {
      this.highScoreEl.textContent = `HIGH SCORE : ${this.saveManager.highScore}`;
    }
  }

  private updateMuteButton(): void {
    if (!this.muteBtn) {
      return;
    }
    const muted = this.audio.isMuted();
    this.muteBtn.innerHTML = muted ? SPEAKER_OFF_SVG : SPEAKER_ON_SVG;
    this.muteBtn.setAttribute('aria-label', muted ? 'Unmute audio' : 'Mute audio');
    this.muteBtn.setAttribute('aria-pressed', String(muted));
    this.muteBtn.title = muted ? 'Unmute audio' : 'Mute audio';
  }
}
