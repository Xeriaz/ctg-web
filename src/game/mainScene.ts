import type { LoadedAssets } from '../assetLoader';
import type { AudioManager } from '../audioManager';
import { BALANCE, getSkin } from '../balance';
import type { SaveManager } from '../saveManager';
import type { RoundResult } from '../types';
import type { EffectBurst } from './effects';
import { GameEngine } from './engine';
import type { CoinSpriteKey } from './luckCoin';

const PLAY_AREA_OUTLINE_PATH = './assets/sprites/play_area_outline.png';
const PAUSE_BUTTON_PATH = './assets/sprites/ui/btn_pause.png';
const TIMES_UP_BANNER_PATH = './assets/sprites/ui/banner_times_up.png';

const BOMB_PATHS: readonly string[] = [
  './assets/sprites/bomb/bomb_00.png',
  './assets/sprites/bomb/bomb_01.png',
  './assets/sprites/bomb/bomb_02.png',
  './assets/sprites/bomb/bomb_03.png',
] as const;

const COIN_PATHS: Record<CoinSpriteKey, string> = {
  front: './assets/sprites/coin/coin_front.png',
  edge: './assets/sprites/coin/coin_edge.png',
  back: './assets/sprites/coin/coin_back.png',
};

const COLOR_NORMAL = '#000000';
const COLOR_LOW_TIME = '#FF0000';
const MAX_FRAME_DELTA = 0.1;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export class MainScene {
  public readonly engine: GameEngine;

  private readonly container: HTMLElement;
  private readonly assets: LoadedAssets;
  private readonly saveManager: SaveManager;
  private readonly audio: AudioManager;
  private readonly onRoundFinish: (result: RoundResult) => void;

  private rootEl: HTMLDivElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private pauseButtonEl: HTMLButtonElement | null = null;
  private pauseOverlayEl: HTMLDivElement | null = null;

  private dpr = 1;
  private rafId: number | null = null;
  private lastFrameTime: number | null = null;
  private mounted = false;
  private hasFinishedRound = false;

  public constructor(
    container: HTMLElement,
    assets: LoadedAssets,
    saveManager: SaveManager,
    audio: AudioManager,
    onRoundFinish: (result: RoundResult) => void,
  ) {
    this.container = container;
    this.assets = assets;
    this.saveManager = saveManager;
    this.audio = audio;
    this.onRoundFinish = onRoundFinish;

    this.engine = new GameEngine(saveManager.selectedSkin, {
      onSfx: (name) => {
        this.audio.playSfx(name);
      },
      onTimeUp: () => {
        this.audio.setMusicDucked(false);
        this.syncOverlayState();
      },
      onRoundComplete: (score, taps) => {
        this.completeRound(score, taps);
      },
    });
  }

  public mount(): void {
    if (this.mounted) {
      return;
    }
    this.mounted = true;
    this.hasFinishedRound = false;
    this.lastFrameTime = null;
    this.engine.reset(this.saveManager.selectedSkin);

    const root = document.createElement('div');
    root.className = 'main-scene';
    root.style.position = 'relative';
    root.style.width = '100%';
    root.style.height = '100%';
    root.style.overflow = 'hidden';
    root.style.background = BALANCE.MAIN_BG_COLOR;
    root.style.touchAction = 'none';
    root.style.userSelect = 'none';

    const canvas = document.createElement('canvas');
    canvas.className = 'main-scene-canvas';
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    root.appendChild(canvas);

    // Pause touch target >= 64x64 logical px (64/480 = 13.333%, 64/800 = 8%) at bottom-right.
    const pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'main-pause-hitbox';
    pauseBtn.setAttribute('aria-label', 'Pause game');
    pauseBtn.style.position = 'absolute';
    pauseBtn.style.right = '0';
    pauseBtn.style.bottom = '0';
    pauseBtn.style.width = `${(BALANCE.MIN_TOUCH_TARGET_PX / BALANCE.VIRTUAL_WIDTH) * 100}%`;
    pauseBtn.style.height = `${(BALANCE.MIN_TOUCH_TARGET_PX / BALANCE.VIRTUAL_HEIGHT) * 100}%`;
    pauseBtn.style.background = 'transparent';
    pauseBtn.style.border = 'none';
    pauseBtn.style.padding = '0';
    pauseBtn.style.margin = '0';
    pauseBtn.style.cursor = 'pointer';
    pauseBtn.style.touchAction = 'none';
    pauseBtn.style.zIndex = '5';
    root.appendChild(pauseBtn);

    // Opaque black Pause Overlay with centered white Cinzel "Game Paused" + Resume controls.
    const pauseOverlay = document.createElement('div');
    pauseOverlay.className = 'main-pause-overlay';
    pauseOverlay.setAttribute('role', 'dialog');
    pauseOverlay.setAttribute('aria-modal', 'true');
    pauseOverlay.setAttribute('aria-label', 'Game Paused');
    pauseOverlay.style.position = 'absolute';
    pauseOverlay.style.inset = '0';
    pauseOverlay.style.background = '#000000';
    pauseOverlay.style.display = 'none';
    pauseOverlay.style.flexDirection = 'column';
    pauseOverlay.style.alignItems = 'center';
    pauseOverlay.style.justifyContent = 'center';
    pauseOverlay.style.gap = '20px';
    pauseOverlay.style.zIndex = '10';
    pauseOverlay.style.cursor = 'pointer';
    pauseOverlay.style.touchAction = 'none';

    const pauseTitle = document.createElement('div');
    pauseTitle.textContent = 'Game Paused';
    pauseTitle.style.fontFamily = '"Cinzel", Georgia, serif';
    pauseTitle.style.fontWeight = '700';
    pauseTitle.style.fontSize = 'clamp(24px, 7vw, 38px)';
    pauseTitle.style.color = '#FFFFFF';
    pauseTitle.style.letterSpacing = '0.04em';
    pauseTitle.style.textAlign = 'center';
    pauseOverlay.appendChild(pauseTitle);

    const resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.textContent = 'RESUME';
    resumeBtn.style.fontFamily = '"Cinzel", Georgia, serif';
    resumeBtn.style.fontWeight = '700';
    resumeBtn.style.fontSize = 'clamp(16px, 4.5vw, 22px)';
    resumeBtn.style.color = '#FFFFFF';
    resumeBtn.style.background = '#1b3b6c';
    resumeBtn.style.border = '2px solid #FFFFFF';
    resumeBtn.style.borderRadius = '8px';
    resumeBtn.style.minWidth = '160px';
    resumeBtn.style.minHeight = '52px';
    resumeBtn.style.padding = '10px 28px';
    resumeBtn.style.cursor = 'pointer';
    resumeBtn.style.touchAction = 'manipulation';
    pauseOverlay.appendChild(resumeBtn);

    const hint = document.createElement('div');
    hint.textContent = 'Tap anywhere or press Esc to resume';
    hint.style.fontFamily = '"Cinzel", Georgia, serif';
    hint.style.fontWeight = '400';
    hint.style.fontSize = 'clamp(12px, 3vw, 15px)';
    hint.style.color = 'rgba(255, 255, 255, 0.72)';
    hint.style.textAlign = 'center';
    pauseOverlay.appendChild(hint);

    // Corner pause icon on overlay (matching original GameMaker obj_pause_Draw_0).
    const overlayCornerBtn = document.createElement('button');
    overlayCornerBtn.type = 'button';
    overlayCornerBtn.setAttribute('aria-label', 'Resume game');
    overlayCornerBtn.style.position = 'absolute';
    overlayCornerBtn.style.right = '0';
    overlayCornerBtn.style.bottom = '0';
    overlayCornerBtn.style.width = `${(BALANCE.MIN_TOUCH_TARGET_PX / BALANCE.VIRTUAL_WIDTH) * 100}%`;
    overlayCornerBtn.style.height = `${(BALANCE.MIN_TOUCH_TARGET_PX / BALANCE.VIRTUAL_HEIGHT) * 100}%`;
    overlayCornerBtn.style.background = 'transparent';
    overlayCornerBtn.style.border = 'none';
    overlayCornerBtn.style.padding = '0';
    overlayCornerBtn.style.cursor = 'pointer';
    overlayCornerBtn.style.display = 'flex';
    overlayCornerBtn.style.alignItems = 'flex-end';
    overlayCornerBtn.style.justifyContent = 'flex-end';

    const pauseIcon = document.createElement('img');
    pauseIcon.src = PAUSE_BUTTON_PATH;
    pauseIcon.alt = '';
    pauseIcon.draggable = false;
    pauseIcon.style.width = '59.375%';
    pauseIcon.style.height = '59.375%';
    pauseIcon.style.marginRight = '6.25%';
    pauseIcon.style.marginBottom = '3.125%';
    pauseIcon.style.pointerEvents = 'none';
    overlayCornerBtn.appendChild(pauseIcon);
    pauseOverlay.appendChild(overlayCornerBtn);

    root.appendChild(pauseOverlay);
    this.container.appendChild(root);

    this.rootEl = root;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.pauseButtonEl = pauseBtn;
    this.pauseOverlayEl = pauseOverlay;

    this.updateCanvasResolution();
    this.syncOverlayState();

    canvas.addEventListener('pointerdown', this.handleCanvasPointerDown);
    pauseBtn.addEventListener('pointerdown', this.handlePausePointerDown);
    pauseBtn.addEventListener('click', this.handlePauseClick);
    pauseOverlay.addEventListener('pointerdown', this.handleOverlayPointerDown);
    pauseOverlay.addEventListener('click', this.handleOverlayClick);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('resize', this.handleResize);

    this.audio.setMusicDucked(false);
    this.audio.playMusic('gameplay');

    this.render();
    this.rafId = window.requestAnimationFrame(this.handleAnimationFrame);
  }

  public unmount(): void {
    if (!this.mounted) {
      return;
    }
    this.mounted = false;

    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.canvas?.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    this.pauseButtonEl?.removeEventListener('pointerdown', this.handlePausePointerDown);
    this.pauseButtonEl?.removeEventListener('click', this.handlePauseClick);
    this.pauseOverlayEl?.removeEventListener('pointerdown', this.handleOverlayPointerDown);
    this.pauseOverlayEl?.removeEventListener('click', this.handleOverlayClick);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('resize', this.handleResize);

    this.audio.setMusicDucked(false);

    if (this.rootEl && this.rootEl.parentNode === this.container) {
      this.container.removeChild(this.rootEl);
    }

    this.rootEl = null;
    this.canvas = null;
    this.ctx = null;
    this.pauseButtonEl = null;
    this.pauseOverlayEl = null;
    this.lastFrameTime = null;
  }

  public setPaused(paused: boolean): void {
    if (this.engine.isTimeUp) {
      return;
    }
    this.engine.setPaused(paused);
    if (!this.engine.isPaused) {
      this.lastFrameTime = null;
    }
    this.audio.setMusicDucked(this.engine.isPaused);
    this.syncOverlayState();
  }

  private completeRound(score: number, taps: number): void {
    if (this.hasFinishedRound || !this.mounted) {
      return;
    }
    this.hasFinishedRound = true;
    const isNewHighScore = this.saveManager.updateHighScore(score);
    this.saveManager.addCash(score);
    this.audio.setMusicDucked(false);
    this.onRoundFinish({
      score,
      taps,
      isNewHighScore,
      cashAwarded: score,
    });
  }

  private readonly handleAnimationFrame = (timestamp: number): void => {
    if (!this.mounted) {
      return;
    }

    if (this.lastFrameTime === null) {
      this.lastFrameTime = timestamp;
    }
    const dt = Math.min(
      MAX_FRAME_DELTA,
      Math.max(0, (timestamp - this.lastFrameTime) / 1000),
    );
    this.lastFrameTime = timestamp;

    this.engine.tick(dt);
    this.render();

    if (this.mounted && !this.hasFinishedRound) {
      this.rafId = window.requestAnimationFrame(this.handleAnimationFrame);
    } else {
      this.rafId = null;
    }
  };

  private readonly handleCanvasPointerDown = (event: PointerEvent): void => {
    if (!this.canvas || !event.isPrimary) {
      return;
    }
    event.preventDefault();
    this.audio.unlock();

    if (this.engine.isPaused || this.engine.isTimeUp) {
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      return;
    }

    const logicalX =
      ((event.clientX - rect.left) / rect.width) * BALANCE.VIRTUAL_WIDTH;
    const logicalY =
      ((event.clientY - rect.top) / rect.height) * BALANCE.VIRTUAL_HEIGHT;

    this.engine.handlePointerDown(logicalX, logicalY);
  };

  private readonly handlePausePointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.audio.unlock();
    if (!this.engine.isTimeUp && !this.engine.isPaused) {
      this.setPaused(true);
    }
  };

  private readonly handlePauseClick = (event: MouseEvent): void => {
    // Supports keyboard activation (Enter/Space) when pointerdown did not fire.
    if (event.detail !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.audio.unlock();
    if (!this.engine.isTimeUp && !this.engine.isPaused) {
      this.setPaused(true);
    }
  };

  private readonly handleOverlayPointerDown = (event: PointerEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.audio.unlock();
    if (this.engine.isPaused) {
      this.setPaused(false);
    }
  };

  private readonly handleOverlayClick = (event: MouseEvent): void => {
    if (event.detail !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.audio.unlock();
    if (this.engine.isPaused) {
      this.setPaused(false);
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !this.engine.isTimeUp) {
      event.preventDefault();
      this.setPaused(!this.engine.isPaused);
    }
  };

  private readonly handleResize = (): void => {
    this.updateCanvasResolution();
    this.render();
  };

  private updateCanvasResolution(): void {
    if (!this.canvas) {
      return;
    }
    const nextDpr = Math.min(Math.max(window.devicePixelRatio || 1, 1), 3);
    const targetW = Math.round(BALANCE.VIRTUAL_WIDTH * nextDpr);
    const targetH = Math.round(BALANCE.VIRTUAL_HEIGHT * nextDpr);
    this.dpr = nextDpr;
    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
  }

  private syncOverlayState(): void {
    if (this.pauseOverlayEl) {
      this.pauseOverlayEl.style.display = this.engine.isPaused ? 'flex' : 'none';
    }
    if (this.pauseButtonEl) {
      const showPause = !this.engine.isPaused && !this.engine.isTimeUp;
      this.pauseButtonEl.style.display = showPause ? 'block' : 'none';
    }
  }

  private tryGetImage(path: string): HTMLImageElement | null {
    try {
      const img = this.assets.getImage(path);
      return img.complete && img.naturalWidth > 0 ? img : null;
    } catch {
      return null;
    }
  }

  private render(): void {
    const ctx = this.ctx;
    if (!ctx) {
      return;
    }

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    // 1. Solid sky-blue background (#0080FF)
    ctx.fillStyle = BALANCE.MAIN_BG_COLOR;
    ctx.fillRect(0, 0, BALANCE.VIRTUAL_WIDTH, BALANCE.VIRTUAL_HEIGHT);

    // 2. Play area outline at (0, 40)
    const outlineImg = this.tryGetImage(PLAY_AREA_OUTLINE_PATH);
    if (outlineImg) {
      ctx.drawImage(
        outlineImg,
        0,
        BALANCE.ARENA_TOP,
        BALANCE.ARENA_WIDTH,
        BALANCE.ARENA_HEIGHT,
      );
    }

    // 3. Entities in exact depth order: Glime -> Luck Coins -> Bombs -> Effects
    this.renderGlime(ctx);
    this.renderLuckCoins(ctx);
    this.renderBombs(ctx);
    this.renderEffects(ctx);

    // 4. HUD (top 0..40 and bottom 760..800 bars)
    this.renderHud(ctx);

    // 5. Floating luck bonus toast
    if (this.engine.toastTimer > 0 && this.engine.toastText.length > 0) {
      this.renderToast(ctx);
    }

    // 6. Centered TIME'S UP banner during 1.2s reveal
    if (this.engine.isTimeUp) {
      const bannerImg = this.tryGetImage(TIMES_UP_BANNER_PATH);
      if (bannerImg) {
        const bannerW = 416;
        const bannerH = 84;
        const bx = (BALANCE.VIRTUAL_WIDTH - bannerW) * 0.5;
        const by =
          BALANCE.ARENA_TOP + (BALANCE.ARENA_HEIGHT - bannerH) * 0.5;
        ctx.drawImage(bannerImg, bx, by, bannerW, bannerH);
      }
    }
  }

  private renderGlime(ctx: CanvasRenderingContext2D): void {
    const glime = this.engine.glime;
    const skin = getSkin(glime.skinId);
    const spritePath = glime.isBlinking ? skin.blinkPath : skin.openPath;
    const img = this.tryGetImage(spritePath);
    if (img) {
      ctx.drawImage(img, glime.x - 40, glime.y - 40, 80, 80);
    }
  }

  private renderLuckCoins(ctx: CanvasRenderingContext2D): void {
    for (const coin of this.engine.luckCoins) {
      const path = COIN_PATHS[coin.getSpriteKey()];
      const img = this.tryGetImage(path);
      if (img) {
        ctx.drawImage(img, coin.x - 32, coin.y - 32, 64, 64);
      }
    }
  }

  private renderBombs(ctx: CanvasRenderingContext2D): void {
    for (const bomb of this.engine.bombs) {
      const path = BOMB_PATHS[bomb.variantIndex] ?? BOMB_PATHS[0];
      const img = path ? this.tryGetImage(path) : null;
      if (!img) {
        continue;
      }
      ctx.save();
      ctx.translate(bomb.x, bomb.y);
      ctx.rotate((bomb.rotationDeg * Math.PI) / 180);
      ctx.drawImage(img, -16, -16, 32, 32);
      ctx.restore();
    }
  }

  private renderEffects(ctx: CanvasRenderingContext2D): void {
    for (const effect of this.engine.effects) {
      this.renderEffectBurst(ctx, effect);
    }
  }

  private renderEffectBurst(
    ctx: CanvasRenderingContext2D,
    effect: EffectBurst,
  ): void {
    const t = effect.progress;
    const easeOut = 1 - Math.pow(1 - t, 2);
    const alpha = Math.max(0, 1 - t);

    ctx.save();
    ctx.translate(effect.x, effect.y);

    if (effect.kind === 'explosion') {
      const flashRadius = lerp(8, 56, easeOut);
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.45).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, flashRadius, 0, Math.PI * 2);
      ctx.fill();

      const coreRadius = lerp(16, 4, t);
      ctx.fillStyle = `rgba(255, 255, 255, ${(alpha * 0.9).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(0, 0, coreRadius, 0, Math.PI * 2);
      ctx.fill();

      const sparkStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      const sparkLineWidth = lerp(3.5, 1.2, t);
      const sparkDotRadius = lerp(3.5, 1.0, t);
      ctx.strokeStyle = sparkStyle;
      ctx.fillStyle = sparkStyle;
      ctx.lineWidth = sparkLineWidth;
      ctx.lineCap = 'round';

      for (const spark of effect.sparks) {
        const dist = lerp(6, 68 * spark.scale, easeOut);
        const tail = Math.max(0, dist - lerp(16, 5, t));

        ctx.beginPath();
        ctx.moveTo(spark.dirX * tail, spark.dirY * tail);
        ctx.lineTo(spark.dirX * dist, spark.dirY * dist);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(
          spark.dirX * dist,
          spark.dirY * dist,
          sparkDotRadius,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    } else {
      const ringRadius = lerp(10, 58, easeOut);
      const ringWidth = lerp(4.5, 1.2, t);
      ctx.strokeStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
      ctx.lineWidth = ringWidth;
      ctx.beginPath();
      ctx.arc(0, 0, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private renderHud(ctx: CanvasRenderingContext2D): void {
    const displayTime = Math.max(0, Math.round(this.engine.timeLeft));
    const timeColor =
      this.engine.timeLeft < BALANCE.LOW_TIME_THRESHOLD
        ? COLOR_LOW_TIME
        : COLOR_NORMAL;

    ctx.save();
    ctx.font = '700 22px "Cinzel", Georgia, serif';
    ctx.textBaseline = 'middle';

    // Top-left: Score
    ctx.fillStyle = COLOR_NORMAL;
    ctx.textAlign = 'left';
    ctx.fillText(`Score: ${this.engine.score}`, 10, 20);

    // Top-right: Time left
    ctx.fillStyle = timeColor;
    ctx.textAlign = 'right';
    ctx.fillText(`Time left: ${displayTime}`, BALANCE.VIRTUAL_WIDTH - 10, 20);

    // Bottom-left: Freeze timer (only when > 0)
    if (this.engine.freezeTime > 0) {
      const displayFreeze = Math.max(1, Math.ceil(this.engine.freezeTime));
      ctx.fillStyle = timeColor;
      ctx.textAlign = 'left';
      ctx.fillText(`Freeze: ${displayFreeze}`, 10, 780);
    }

    // Bottom-right: Pause icon (inside 40px bottom bar; interactive hitbox is 64x64)
    if (!this.engine.isTimeUp) {
      const pauseImg = this.tryGetImage(PAUSE_BUTTON_PATH);
      if (pauseImg) {
        ctx.drawImage(pauseImg, 438, 761, 38, 38);
      }
    }

    ctx.restore();
  }

  private renderToast(ctx: CanvasRenderingContext2D): void {
    const alpha = Math.max(
      0,
      Math.min(
        1,
        this.engine.toastTimer / Math.max(BALANCE.LUCK_TOAST_DURATION, 0.001),
      ),
    );
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 26px "Cinzel", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#000000';
    ctx.fillStyle = '#FFFFFF';
    const x = BALANCE.VIRTUAL_WIDTH * 0.5;
    const y = BALANCE.ARENA_TOP + 34;
    ctx.strokeText(this.engine.toastText, x, y);
    ctx.fillText(this.engine.toastText, x, y);
    ctx.restore();
  }
}
