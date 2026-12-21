import type { AudioManager } from '../audioManager';
import type { SaveManager } from '../saveManager';
import type { RoundResult, ScreenId } from '../types';

const BG_GAME_OVER_PATH = './assets/backgrounds/bg_game_over.png';
const BANNER_TIMES_UP_PATH = './assets/sprites/ui/banner_times_up.png';
const DEAD_GLIME_PATH = './assets/sprites/dead_glime.png';
const BTN_SHOP_PATH = './assets/sprites/ui/btn_shop.png';
const BTN_PLAY_AGAIN_PATH = './assets/sprites/ui/btn_play_again.png';
const COIN_FRONT_PATH = './assets/sprites/coin/coin_front.png';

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

export class GameOverScreen {
  private root: HTMLDivElement | null = null;
  private cleanups: Array<() => void> = [];

  constructor(
    private readonly container: HTMLElement,
    private readonly saveManager: SaveManager,
    private readonly audio: AudioManager,
    private readonly result: RoundResult,
    private readonly onNavigate: (screen: ScreenId) => void,
  ) {}

  public mount(): void {
    this.unmount();

    const root = document.createElement('div');
    root.className = 'ctg-screen screen screen-game-over';
    root.style.cssText = [
      'position: relative',
      'width: 100%',
      'height: 100%',
      'overflow: hidden',
      'background-color: #1f0f0f',
      'font-family: "Cinzel", Georgia, serif',
      'user-select: none',
      '-webkit-user-select: none',
    ].join(';');

    const bgImg = document.createElement('img');
    bgImg.src = BG_GAME_OVER_PATH;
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
      'gap: 10px',
    ].join(';');

    // Top: TIME'S UP banner
    const bannerWrap = document.createElement('div');
    bannerWrap.style.cssText = [
      'flex: 0 0 auto',
      'width: 100%',
      'max-width: 416px',
      'height: 76px',
      'margin: 0 auto',
      'display: flex',
      'align-items: center',
      'justify-content: center',
    ].join(';');

    const bannerImg = document.createElement('img');
    bannerImg.src = BANNER_TIMES_UP_PATH;
    bannerImg.alt = "TIME'S UP";
    bannerImg.draggable = false;
    bannerImg.style.cssText = [
      'max-width: 100%',
      'max-height: 100%',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    bannerWrap.appendChild(bannerImg);
    safeLayer.appendChild(bannerWrap);

    // Center: dead_glime.png + non-overlapping SHOP button row
    const centerBlock = document.createElement('div');
    centerBlock.style.cssText = [
      'flex: 1 1 auto',
      'min-height: 0',
      'width: 100%',
      'max-width: 416px',
      'margin: 0 auto',
      'display: flex',
      'flex-direction: column',
      'justify-content: center',
      'gap: 8px',
    ].join(';');

    const deadGlimeWrap = document.createElement('div');
    deadGlimeWrap.style.cssText = [
      'flex: 1 1 0',
      'min-height: 110px',
      'width: 100%',
      'display: flex',
      'align-items: center',
      'justify-content: center',
      'overflow: hidden',
    ].join(';');

    const deadGlimeImg = document.createElement('img');
    deadGlimeImg.src = DEAD_GLIME_PATH;
    deadGlimeImg.alt = 'Defeated Glime';
    deadGlimeImg.draggable = false;
    deadGlimeImg.style.cssText = [
      'max-width: 100%',
      'max-height: 100%',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    deadGlimeWrap.appendChild(deadGlimeImg);
    centerBlock.appendChild(deadGlimeWrap);

    const shopRow = document.createElement('div');
    shopRow.style.cssText = [
      'flex: 0 0 auto',
      'display: flex',
      'justify-content: flex-end',
      'align-items: center',
      'width: 100%',
    ].join(';');

    const shopBtn = document.createElement('button');
    shopBtn.type = 'button';
    shopBtn.className = 'ctg-img-btn';
    shopBtn.setAttribute('aria-label', 'Shop');
    shopBtn.style.cssText = [
      'width: 128px',
      'height: 64px',
      'min-width: 128px',
      'min-height: 64px',
      'padding: 0',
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
    shopImg.style.cssText = 'width: 100%; height: 100%; object-fit: contain; pointer-events: none;';
    shopBtn.appendChild(shopImg);

    const onShopClick = (): void => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.onNavigate('shop');
    };
    shopBtn.addEventListener('click', onShopClick);
    this.cleanups.push(() => shopBtn.removeEventListener('click', onShopClick));
    this.cleanups.push(applyPressFeedback(shopBtn));
    shopRow.appendChild(shopBtn);
    centerBlock.appendChild(shopRow);

    safeLayer.appendChild(centerBlock);

    // Stats block (displays result.cashAwarded directly — MainScene already awarded cash)
    const statsBlock = document.createElement('div');
    statsBlock.style.cssText = [
      'flex: 0 0 auto',
      'width: 100%',
      'max-width: 416px',
      'margin: 0 auto',
      'box-sizing: border-box',
      'padding: 10px 14px',
      'border-radius: 10px',
      'background: rgba(0, 0, 0, 0.36)',
      'display: flex',
      'flex-direction: column',
      'gap: 6px',
    ].join(';');

    const highScoreRow = document.createElement('div');
    highScoreRow.style.cssText = [
      'display: flex',
      'align-items: baseline',
      'gap: 10px',
      'flex-wrap: wrap',
    ].join(';');

    const highScoreLabel = document.createElement('div');
    highScoreLabel.textContent = `HIGH SCORE : ${this.saveManager.highScore}`;
    highScoreLabel.style.cssText = [
      'color: #ffffff',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(22px, 4.8vw)',
      'text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.85)',
    ].join(';');
    highScoreRow.appendChild(highScoreLabel);

    if (this.result.isNewHighScore) {
      const newBadge = document.createElement('span');
      newBadge.textContent = 'NEW!';
      newBadge.style.cssText = [
        'color: #ffdb47',
        'font-family: "Cinzel", Georgia, serif',
        'font-weight: 700',
        'font-size: min(19px, 4.2vw)',
        'text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.9)',
        'letter-spacing: 0.05em',
      ].join(';');
      highScoreRow.appendChild(newBadge);
    }
    statsBlock.appendChild(highScoreRow);

    const scoreLabel = document.createElement('div');
    scoreLabel.textContent = `SCORE : ${this.result.score}`;
    scoreLabel.style.cssText = [
      'color: #ffffff',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(22px, 4.8vw)',
      'text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.85)',
    ].join(';');
    statsBlock.appendChild(scoreLabel);

    const cashRow = document.createElement('div');
    cashRow.style.cssText = [
      'display: flex',
      'align-items: center',
      'gap: 8px',
    ].join(';');

    const coinImg = document.createElement('img');
    coinImg.src = COIN_FRONT_PATH;
    coinImg.alt = 'Cash';
    coinImg.draggable = false;
    coinImg.style.cssText = [
      'width: 28px',
      'height: 28px',
      'flex: 0 0 28px',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    cashRow.appendChild(coinImg);

    const cashEarnedLabel = document.createElement('div');
    cashEarnedLabel.textContent = `+${this.result.cashAwarded} CASH`;
    cashEarnedLabel.style.cssText = [
      'color: #ffe05c',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(20px, 4.5vw)',
      'text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.85)',
    ].join(';');
    cashRow.appendChild(cashEarnedLabel);
    statsBlock.appendChild(cashRow);

    safeLayer.appendChild(statsBlock);

    // Bottom: PLAY AGAIN button
    const playAgainBtn = document.createElement('button');
    playAgainBtn.type = 'button';
    playAgainBtn.className = 'ctg-img-btn';
    playAgainBtn.setAttribute('aria-label', 'Play Again');
    playAgainBtn.style.cssText = [
      'flex: 0 0 auto',
      'width: 100%',
      'max-width: 416px',
      'min-height: 64px',
      'aspect-ratio: 416 / 84',
      'margin: 0 auto',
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

    const playAgainImg = document.createElement('img');
    playAgainImg.src = BTN_PLAY_AGAIN_PATH;
    playAgainImg.alt = 'PLAY AGAIN';
    playAgainImg.draggable = false;
    playAgainImg.style.cssText = [
      'width: 100%',
      'height: 100%',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    playAgainBtn.appendChild(playAgainImg);

    const onPlayAgainClick = (): void => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.onNavigate('main');
    };
    playAgainBtn.addEventListener('click', onPlayAgainClick);
    this.cleanups.push(() => playAgainBtn.removeEventListener('click', onPlayAgainClick));
    this.cleanups.push(applyPressFeedback(playAgainBtn));

    safeLayer.appendChild(playAgainBtn);
    root.appendChild(safeLayer);

    this.container.appendChild(root);
    this.root = root;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.audio.unlock();
        this.audio.playSfx('click');
        this.onNavigate('title');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    this.cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

    this.audio.playMusic('game_over');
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
  }
}
