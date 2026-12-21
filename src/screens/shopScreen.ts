import type { AudioManager } from '../audioManager';
import { BALANCE, SKINS, getSkinPointsPerTap } from '../balance';
import type { SaveManager } from '../saveManager';
import type { ScreenId } from '../types';

const BG_SHOP_PATH = './assets/backgrounds/bg_shop.png';
const BANNER_SHOP_PATH = './assets/sprites/ui/banner_shop.png';
const BTN_BACK_PATH = './assets/sprites/ui/btn_back.png';
const BTN_NEXT_PATH = './assets/sprites/ui/btn_next.png';
const BTN_PLAY_PATH = './assets/sprites/ui/btn_play.png';
const COIN_FRONT_PATH = './assets/sprites/coin/coin_front.png';

const FEEDBACK_DURATION_MS = 1500;

interface CardSlotRefs {
  button: HTMLButtonElement;
  ptsLabel: HTMLDivElement;
  spriteImg: HTMLImageElement;
  statusLabel: HTMLDivElement;
  skinId: number;
}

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

export class ShopScreen {
  private root: HTMLDivElement | null = null;
  private feedbackEl: HTMLDivElement | null = null;
  private pageLabelEl: HTMLDivElement | null = null;
  private cashLabelEl: HTMLDivElement | null = null;
  private backBtn: HTMLButtonElement | null = null;
  private nextBtn: HTMLButtonElement | null = null;
  private cardSlots: CardSlotRefs[] = [];
  private cleanups: Array<() => void> = [];

  private currentPage = 0;
  private totalPages = 1;
  private feedbackTimeoutId: number | null = null;
  private feedbackFadeTimeoutId: number | null = null;

  constructor(
    private readonly container: HTMLElement,
    private readonly saveManager: SaveManager,
    private readonly audio: AudioManager,
    private readonly onNavigate: (screen: ScreenId) => void,
  ) {}

  public mount(): void {
    this.unmount();

    this.totalPages = Math.max(1, Math.ceil(SKINS.length / BALANCE.SKINS_PER_PAGE));
    this.currentPage = Math.max(
      0,
      Math.min(
        this.totalPages - 1,
        Math.floor(this.saveManager.selectedSkin / BALANCE.SKINS_PER_PAGE),
      ),
    );

    const root = document.createElement('div');
    root.className = 'ctg-screen screen screen-shop';
    root.style.cssText = [
      'position: relative',
      'width: 100%',
      'height: 100%',
      'overflow: hidden',
      'background-color: #1c1714',
      `background-image: url("${BG_SHOP_PATH}")`,
      'background-repeat: repeat',
      'background-size: 256px 256px',
      'font-family: "Cinzel", Georgia, serif',
      'user-select: none',
      '-webkit-user-select: none',
    ].join(';');

    const safeLayer = document.createElement('div');
    safeLayer.style.cssText = [
      'position: relative',
      'z-index: 1',
      'width: 100%',
      'height: 100%',
      'box-sizing: border-box',
      'padding: calc(12px + env(safe-area-inset-top, 0px)) calc(14px + env(safe-area-inset-right, 0px)) calc(14px + env(safe-area-inset-bottom, 0px)) calc(14px + env(safe-area-inset-left, 0px))',
      'display: flex',
      'flex-direction: column',
      'gap: 8px',
    ].join(';');

    // Header bar: subtle Back-to-Title button + SHOP banner + symmetrical spacer
    const headerRow = document.createElement('div');
    headerRow.style.cssText = [
      'display: flex',
      'align-items: center',
      'justify-content: space-between',
      'gap: 8px',
      'width: 100%',
      'flex: 0 0 auto',
    ].join(';');

    const titleBackBtn = document.createElement('button');
    titleBackBtn.type = 'button';
    titleBackBtn.className = 'ctg-btn';
    titleBackBtn.setAttribute('aria-label', 'Back to Title');
    titleBackBtn.title = 'Back to Title (Esc)';
    titleBackBtn.innerHTML = `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="15 18 9 12 15 6"/></svg>`;
    titleBackBtn.style.cssText = [
      'flex: 0 0 auto',
      'width: 48px',
      'height: 48px',
      'min-width: 48px',
      'min-height: 48px',
      'border-radius: 12px',
      'border: 1.5px solid rgba(255, 255, 255, 0.28)',
      'background: rgba(16, 14, 12, 0.65)',
      'color: #ffffff',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'cursor: pointer',
      'padding: 0',
      'transition: transform 0.08s ease, filter 0.08s ease',
      'touch-action: manipulation',
    ].join(';');
    const onTitleBackClick = (): void => {
      this.exitToTitle();
    };
    titleBackBtn.addEventListener('click', onTitleBackClick);
    this.cleanups.push(() => titleBackBtn.removeEventListener('click', onTitleBackClick));
    this.cleanups.push(applyPressFeedback(titleBackBtn));
    headerRow.appendChild(titleBackBtn);

    const bannerWrap = document.createElement('div');
    bannerWrap.style.cssText = [
      'flex: 1 1 auto',
      'min-width: 0',
      'height: 70px',
      'display: flex',
      'align-items: center',
      'justify-content: center',
    ].join(';');

    const bannerImg = document.createElement('img');
    bannerImg.src = BANNER_SHOP_PATH;
    bannerImg.alt = 'SHOP';
    bannerImg.draggable = false;
    bannerImg.style.cssText = [
      'max-width: 100%',
      'max-height: 100%',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    bannerWrap.appendChild(bannerImg);
    headerRow.appendChild(bannerWrap);

    // Right spacer matching back button width to keep banner centered
    const rightSpacer = document.createElement('div');
    rightSpacer.style.cssText = 'flex: 0 0 48px; width: 48px; height: 48px;';
    headerRow.appendChild(rightSpacer);

    safeLayer.appendChild(headerRow);

    // Feedback banner
    const feedbackEl = document.createElement('div');
    feedbackEl.setAttribute('role', 'status');
    feedbackEl.setAttribute('aria-live', 'polite');
    feedbackEl.style.cssText = [
      'flex: 0 0 auto',
      'min-height: 24px',
      'line-height: 24px',
      'text-align: center',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(16px, 3.8vw)',
      'color: #ffe666',
      'text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.9)',
      'opacity: 0',
      'transition: opacity 0.35s ease',
    ].join(';');
    this.feedbackEl = feedbackEl;
    safeLayer.appendChild(feedbackEl);

    // 3x2 skin grid
    const grid = document.createElement('div');
    grid.style.cssText = [
      'flex: 1 1 auto',
      'min-height: 0',
      'display: grid',
      'grid-template-columns: repeat(3, minmax(0, 1fr))',
      'grid-template-rows: repeat(2, minmax(0, 1fr))',
      'gap: 10px',
      'width: 100%',
    ].join(';');

    this.cardSlots = [];
    for (let slot = 0; slot < BALANCE.SKINS_PER_PAGE; slot++) {
      const cardBtn = document.createElement('button');
      cardBtn.type = 'button';
      cardBtn.className = 'ctg-btn';
      cardBtn.style.cssText = [
        'width: 100%',
        'height: 100%',
        'min-height: 112px',
        'box-sizing: border-box',
        'padding: 6px 4px',
        'border-radius: 10px',
        'display: flex',
        'flex-direction: column',
        'align-items: center',
        'justify-content: space-between',
        'gap: 4px',
        'cursor: pointer',
        'font-family: "Cinzel", Georgia, serif',
        'transition: transform 0.08s ease, filter 0.08s ease',
        'touch-action: manipulation',
      ].join(';');

      const ptsLabel = document.createElement('div');
      ptsLabel.style.cssText = [
        'font-size: min(12px, 3vw)',
        'font-weight: 400',
        'line-height: 1.1',
        'text-align: center',
        'pointer-events: none',
        'white-space: nowrap',
      ].join(';');

      const spriteImg = document.createElement('img');
      spriteImg.draggable = false;
      spriteImg.style.cssText = [
        'width: min(80px, 100%)',
        'height: min(80px, 100%)',
        'max-width: 80px',
        'max-height: 80px',
        'flex: 1 1 0',
        'min-height: 48px',
        'object-fit: contain',
        'pointer-events: none',
      ].join(';');

      const statusLabel = document.createElement('div');
      statusLabel.style.cssText = [
        'font-size: min(14px, 3.3vw)',
        'font-weight: 700',
        'line-height: 1.1',
        'text-align: center',
        'text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.85)',
        'pointer-events: none',
        'white-space: nowrap',
      ].join(';');

      cardBtn.appendChild(ptsLabel);
      cardBtn.appendChild(spriteImg);
      cardBtn.appendChild(statusLabel);

      const slotIndex = slot;
      const onCardClick = (): void => {
        this.onSkinCardClicked(slotIndex);
      };
      cardBtn.addEventListener('click', onCardClick);
      this.cleanups.push(() => cardBtn.removeEventListener('click', onCardClick));
      this.cleanups.push(applyPressFeedback(cardBtn));

      grid.appendChild(cardBtn);
      this.cardSlots.push({
        button: cardBtn,
        ptsLabel,
        spriteImg,
        statusLabel,
        skinId: -1,
      });
    }
    safeLayer.appendChild(grid);

    // Pagination bar
    const paginationBar = document.createElement('div');
    paginationBar.style.cssText = [
      'flex: 0 0 auto',
      'display: flex',
      'align-items: center',
      'justify-content: center',
      'gap: 16px',
      'width: 100%',
    ].join(';');

    const backBtn = document.createElement('button');
    backBtn.type = 'button';
    backBtn.className = 'ctg-img-btn';
    backBtn.setAttribute('aria-label', 'Previous page');
    backBtn.style.cssText = [
      'width: 72px',
      'height: 64px',
      'min-width: 64px',
      'min-height: 64px',
      'padding: 10px 14px',
      'border: none',
      'background: transparent',
      'cursor: pointer',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'transition: transform 0.08s ease, filter 0.08s ease, opacity 0.15s ease',
      'touch-action: manipulation',
    ].join(';');
    const backImg = document.createElement('img');
    backImg.src = BTN_BACK_PATH;
    backImg.alt = 'Previous';
    backImg.draggable = false;
    backImg.style.cssText = 'width: 100%; height: 100%; object-fit: contain; pointer-events: none;';
    backBtn.appendChild(backImg);

    const onBackClick = (): void => {
      if (this.currentPage <= 0) {
        return;
      }
      this.audio.unlock();
      this.audio.playSfx('click');
      this.currentPage -= 1;
      this.refreshUI();
    };
    backBtn.addEventListener('click', onBackClick);
    this.cleanups.push(() => backBtn.removeEventListener('click', onBackClick));
    this.cleanups.push(applyPressFeedback(backBtn));
    this.backBtn = backBtn;
    paginationBar.appendChild(backBtn);

    const pageLabelEl = document.createElement('div');
    pageLabelEl.style.cssText = [
      'flex: 1 1 auto',
      'text-align: center',
      'color: #ffffff',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(18px, 4.2vw)',
      'text-shadow: 1px 1px 2px rgba(0, 0, 0, 0.85)',
    ].join(';');
    this.pageLabelEl = pageLabelEl;
    paginationBar.appendChild(pageLabelEl);

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ctg-img-btn';
    nextBtn.setAttribute('aria-label', 'Next page');
    nextBtn.style.cssText = [
      'width: 72px',
      'height: 64px',
      'min-width: 64px',
      'min-height: 64px',
      'padding: 10px 14px',
      'border: none',
      'background: transparent',
      'cursor: pointer',
      'display: inline-flex',
      'align-items: center',
      'justify-content: center',
      'transition: transform 0.08s ease, filter 0.08s ease, opacity 0.15s ease',
      'touch-action: manipulation',
    ].join(';');
    const nextImg = document.createElement('img');
    nextImg.src = BTN_NEXT_PATH;
    nextImg.alt = 'Next';
    nextImg.draggable = false;
    nextImg.style.cssText = 'width: 100%; height: 100%; object-fit: contain; pointer-events: none;';
    nextBtn.appendChild(nextImg);

    const onNextClick = (): void => {
      if (this.currentPage >= this.totalPages - 1) {
        return;
      }
      this.audio.unlock();
      this.audio.playSfx('click');
      this.currentPage += 1;
      this.refreshUI();
    };
    nextBtn.addEventListener('click', onNextClick);
    this.cleanups.push(() => nextBtn.removeEventListener('click', onNextClick));
    this.cleanups.push(applyPressFeedback(nextBtn));
    this.nextBtn = nextBtn;
    paginationBar.appendChild(nextBtn);

    safeLayer.appendChild(paginationBar);

    // Bottom bar: Cash HUD + PLAY button
    const bottomBar = document.createElement('div');
    bottomBar.style.cssText = [
      'flex: 0 0 auto',
      'min-height: 68px',
      'display: flex',
      'align-items: center',
      'justify-content: space-between',
      'gap: 12px',
      'width: 100%',
    ].join(';');

    const cashRow = document.createElement('div');
    cashRow.style.cssText = [
      'flex: 1 1 auto',
      'min-width: 0',
      'display: flex',
      'align-items: center',
      'gap: 8px',
    ].join(';');

    const coinImg = document.createElement('img');
    coinImg.src = COIN_FRONT_PATH;
    coinImg.alt = 'Cash';
    coinImg.draggable = false;
    coinImg.style.cssText = [
      'width: 48px',
      'height: 48px',
      'flex: 0 0 48px',
      'object-fit: contain',
      'pointer-events: none',
    ].join(';');
    cashRow.appendChild(coinImg);

    const cashLabelEl = document.createElement('div');
    cashLabelEl.style.cssText = [
      'color: #ffffff',
      'font-family: "Cinzel", Georgia, serif',
      'font-weight: 700',
      'font-size: min(24px, 5.4vw)',
      'text-shadow: 2px 2px 3px rgba(0, 0, 0, 0.85)',
      'white-space: nowrap',
      'overflow: hidden',
      'text-overflow: ellipsis',
    ].join(';');
    this.cashLabelEl = cashLabelEl;
    cashRow.appendChild(cashLabelEl);
    bottomBar.appendChild(cashRow);

    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'ctg-img-btn';
    playBtn.setAttribute('aria-label', 'Play');
    playBtn.style.cssText = [
      'flex: 0 0 auto',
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
    const playImg = document.createElement('img');
    playImg.src = BTN_PLAY_PATH;
    playImg.alt = 'PLAY';
    playImg.draggable = false;
    playImg.style.cssText = 'width: 100%; height: 100%; object-fit: contain; pointer-events: none;';
    playBtn.appendChild(playImg);

    const onPlayClick = (): void => {
      this.audio.unlock();
      this.audio.playSfx('click');
      this.saveManager.save();
      this.onNavigate('main');
    };
    playBtn.addEventListener('click', onPlayClick);
    this.cleanups.push(() => playBtn.removeEventListener('click', onPlayClick));
    this.cleanups.push(applyPressFeedback(playBtn));
    bottomBar.appendChild(playBtn);

    safeLayer.appendChild(bottomBar);
    root.appendChild(safeLayer);

    this.container.appendChild(root);
    this.root = root;

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        this.exitToTitle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    this.cleanups.push(() => window.removeEventListener('keydown', onKeyDown));

    const unsub = this.saveManager.subscribe(() => {
      this.refreshUI();
    });
    if (typeof unsub === 'function') {
      this.cleanups.push(unsub);
    }

    this.refreshUI();
    this.audio.playMusic('shop');
  }

  public unmount(): void {
    this.clearFeedbackTimers();
    for (const cleanup of this.cleanups) {
      cleanup();
    }
    this.cleanups = [];
    if (this.root && this.root.parentNode) {
      this.root.parentNode.removeChild(this.root);
    }
    this.root = null;
    this.feedbackEl = null;
    this.pageLabelEl = null;
    this.cashLabelEl = null;
    this.backBtn = null;
    this.nextBtn = null;
    this.cardSlots = [];
  }

  public getCurrentPage(): number {
    return this.currentPage;
  }

  public goToPage(pageIdx: number): void {
    this.currentPage = Math.max(0, Math.min(this.totalPages - 1, pageIdx));
    this.refreshUI();
  }

  public refreshUI(): void {
    if (this.cashLabelEl) {
      this.cashLabelEl.textContent = String(this.saveManager.cash);
    }
    if (this.pageLabelEl) {
      this.pageLabelEl.textContent = `Page ${this.currentPage + 1} / ${this.totalPages}`;
    }

    const onFirst = this.currentPage <= 0;
    const onLast = this.currentPage >= this.totalPages - 1;
    if (this.backBtn) {
      this.backBtn.disabled = onFirst;
      this.backBtn.style.opacity = onFirst ? '0.35' : '1';
      this.backBtn.style.cursor = onFirst ? 'default' : 'pointer';
    }
    if (this.nextBtn) {
      this.nextBtn.disabled = onLast;
      this.nextBtn.style.opacity = onLast ? '0.35' : '1';
      this.nextBtn.style.cursor = onLast ? 'default' : 'pointer';
    }

    const startId = this.currentPage * BALANCE.SKINS_PER_PAGE;
    for (let slot = 0; slot < this.cardSlots.length; slot++) {
      const ref = this.cardSlots[slot];
      if (!ref) {
        continue;
      }
      const skinId = startId + slot;
      const skin = SKINS[skinId];
      if (!skin) {
        ref.button.style.visibility = 'hidden';
        ref.button.disabled = true;
        ref.skinId = -1;
        continue;
      }

      ref.button.style.visibility = 'visible';
      ref.button.disabled = false;
      ref.skinId = skin.id;

      const isEquipped = this.saveManager.selectedSkin === skin.id;
      const isOwned = this.saveManager.isSkinOwned(skin.id);
      const canAfford = this.saveManager.canAffordSkin(skin.id);

      // Exact original behavior: blink sprite when equipped, open sprite otherwise
      ref.spriteImg.src = isEquipped ? skin.blinkPath : skin.openPath;
      ref.spriteImg.alt = skin.name;

      const ptsPerTap = getSkinPointsPerTap(skin.id);
      ref.ptsLabel.textContent = `+${ptsPerTap}/tap`;

      if (isEquipped) {
        ref.statusLabel.textContent = 'EQUIPPED';
        ref.statusLabel.style.color = '#73ff94';
        ref.ptsLabel.style.color = '#ffeb8c';
        ref.button.style.background = 'rgba(26, 61, 36, 0.88)';
        ref.button.style.border = '3px solid #73ff94';
        ref.button.setAttribute('aria-label', `${skin.name}, +${ptsPerTap} per tap, equipped`);
      } else if (isOwned) {
        ref.statusLabel.textContent = 'Owned';
        ref.statusLabel.style.color = '#ffffff';
        ref.ptsLabel.style.color = '#d1ebff';
        ref.button.style.background = 'rgba(28, 38, 56, 0.84)';
        ref.button.style.border = '2px solid rgba(191, 214, 245, 0.8)';
        ref.button.setAttribute('aria-label', `${skin.name}, +${ptsPerTap} per tap, owned, equip`);
      } else if (canAfford) {
        ref.statusLabel.textContent = skin.priceLabel;
        ref.statusLabel.style.color = '#ffe059';
        ref.ptsLabel.style.color = '#f2f2d9';
        ref.button.style.background = 'rgba(43, 36, 20, 0.86)';
        ref.button.style.border = '2px solid rgba(255, 219, 82, 0.92)';
        ref.button.setAttribute('aria-label', `Buy ${skin.name} for ${skin.priceLabel}, +${ptsPerTap} per tap`);
      } else {
        ref.statusLabel.textContent = skin.priceLabel;
        ref.statusLabel.style.color = '#ff7373';
        ref.ptsLabel.style.color = '#adadba';
        ref.button.style.background = 'rgba(20, 20, 26, 0.78)';
        ref.button.style.border = '1px solid rgba(107, 92, 92, 0.6)';
        ref.button.setAttribute('aria-label', `${skin.name}, locked, costs ${skin.priceLabel}`);
      }
    }
  }

  private onSkinCardClicked(slot: number): void {
    const ref = this.cardSlots[slot];
    if (!ref || ref.skinId < 0) {
      return;
    }
    const skin = SKINS[ref.skinId];
    if (!skin) {
      return;
    }

    this.audio.unlock();

    if (this.saveManager.isSkinOwned(skin.id)) {
      if (this.saveManager.selectedSkin !== skin.id) {
        this.saveManager.equipSkin(skin.id);
        this.showFeedback(`${skin.name} Equipped!`, '#8cffad');
      } else {
        this.showFeedback(`${skin.name} Already Equipped`, '#d9ebff');
      }
      this.audio.playSfx('click');
      this.refreshUI();
      return;
    }

    if (this.saveManager.canAffordSkin(skin.id)) {
      const bought = this.saveManager.buySkin(skin.id);
      if (bought) {
        this.audio.playSfx('coin_spawn');
        this.showFeedback(`Unlocked ${skin.name}!`, '#ffe666');
        this.refreshUI();
        return;
      }
    }

    this.audio.playSfx('click');
    this.showFeedback('Not enough cash!', '#ff7373');
  }

  private showFeedback(message: string, color: string): void {
    if (!this.feedbackEl) {
      return;
    }
    this.clearFeedbackTimers();
    this.feedbackEl.textContent = message;
    this.feedbackEl.style.color = color;
    this.feedbackEl.style.opacity = '1';

    this.feedbackFadeTimeoutId = window.setTimeout(() => {
      if (this.feedbackEl) {
        this.feedbackEl.style.opacity = '0';
      }
    }, Math.max(0, FEEDBACK_DURATION_MS - 350));

    this.feedbackTimeoutId = window.setTimeout(() => {
      if (this.feedbackEl) {
        this.feedbackEl.textContent = '';
      }
    }, FEEDBACK_DURATION_MS);
  }

  private clearFeedbackTimers(): void {
    if (this.feedbackTimeoutId !== null) {
      window.clearTimeout(this.feedbackTimeoutId);
      this.feedbackTimeoutId = null;
    }
    if (this.feedbackFadeTimeoutId !== null) {
      window.clearTimeout(this.feedbackFadeTimeoutId);
      this.feedbackFadeTimeoutId = null;
    }
  }

  private exitToTitle(): void {
    this.audio.unlock();
    this.audio.playSfx('click');
    this.saveManager.save();
    this.onNavigate('title');
  }
}
