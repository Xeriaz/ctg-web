import { BALANCE, getSkinPointsPerTap } from '../balance';
import { LuckEffect } from '../types';
import type { Rect, SfxName } from '../types';
import { BombEntity } from './bomb';
import { EffectBurst } from './effects';
import { DEFAULT_ARENA, GlimeEntity } from './glime';
import { LuckCoinEntity } from './luckCoin';

export interface GameEngineCallbacks {
  onSfx?: (name: SfxName) => void;
  onTimeUp?: () => void;
  onRoundComplete?: (score: number, taps: number) => void;
}

export class GameEngine {
  public score = 0;
  public tapCount = 0;
  public timeLeft: number = BALANCE.ROUND_DURATION;
  public freezeTime = 0;
  public nextBonusPts: number = BALANCE.LUCK_BONUS_PTS_INITIAL;
  public isPaused = false;
  public isTimeUp = false;
  public roundFinished = false;
  public arenaRect: Rect = { ...DEFAULT_ARENA };
  public glime: GlimeEntity;
  public bombs: BombEntity[] = [];
  public luckCoins: LuckCoinEntity[] = [];
  public effects: EffectBurst[] = [];
  public toastText = '';
  public toastTimer = 0;
  public selectedSkin = 0;

  public onSfx?: (name: SfxName) => void;
  public onTimeUp?: () => void;
  public onRoundComplete?: (score: number, taps: number) => void;

  private luckSpawnTimer: number = BALANCE.LUCK_SPAWN_MIN;
  private timeUpTimer = 0;
  private readonly rng: () => number;

  public constructor(
    selectedSkin = 0,
    callbacks?: GameEngineCallbacks,
    rng: () => number = Math.random,
  ) {
    this.rng = rng;
    if (callbacks?.onSfx) {
      this.onSfx = callbacks.onSfx;
    }
    if (callbacks?.onTimeUp) {
      this.onTimeUp = callbacks.onTimeUp;
    }
    if (callbacks?.onRoundComplete) {
      this.onRoundComplete = callbacks.onRoundComplete;
    }
    this.glime = new GlimeEntity(selectedSkin, this.arenaRect, this.rng);
    this.reset(selectedSkin);
  }

  public reset(selectedSkin: number): void {
    this.selectedSkin = Math.max(
      0,
      Math.min(BALANCE.SKIN_COUNT - 1, Math.trunc(selectedSkin)),
    );
    this.score = 0;
    this.tapCount = 0;
    this.timeLeft = BALANCE.ROUND_DURATION;
    this.freezeTime = 0;
    this.nextBonusPts = BALANCE.LUCK_BONUS_PTS_INITIAL;
    this.isPaused = false;
    this.isTimeUp = false;
    this.roundFinished = false;
    this.timeUpTimer = 0;
    this.toastText = '';
    this.toastTimer = 0;
    this.luckSpawnTimer = this.rollLuckSpawnInterval();
    this.bombs = [];
    this.luckCoins = [];
    this.effects = [];
    this.glime = new GlimeEntity(this.selectedSkin, this.arenaRect, this.rng);
  }

  public tick(delta: number): void {
    const dt = Math.max(0, delta);

    if (this.isTimeUp) {
      this.stepEffects(dt);
      if (!this.roundFinished) {
        this.timeUpTimer -= dt;
        if (this.timeUpTimer <= 0) {
          this.roundFinished = true;
          this.onRoundComplete?.(this.score, this.tapCount);
        }
      }
      return;
    }

    if (this.isPaused || dt <= 0) {
      return;
    }

    this.timeLeft -= dt * BALANCE.TIMER_TICK_RATE;

    const wasFrozen = this.freezeTime > 0;
    if (this.freezeTime > 0) {
      this.freezeTime = Math.max(0, this.freezeTime - dt * BALANCE.TIMER_TICK_RATE);
    }
    if (wasFrozen && this.freezeTime <= 0) {
      for (const bomb of this.bombs) {
        bomb.setFrozen(false);
      }
    }

    if (this.timeLeft <= 0) {
      this.triggerTimeUp();
      return;
    }

    if (this.glime.step(dt)) {
      this.onSfx?.('bounce');
    }

    for (const bomb of this.bombs) {
      bomb.step(dt);
    }

    for (let i = this.luckCoins.length - 1; i >= 0; i -= 1) {
      const coin = this.luckCoins[i];
      if (coin && coin.step(dt)) {
        this.luckCoins.splice(i, 1);
      }
    }

    this.luckSpawnTimer -= dt;
    if (this.luckSpawnTimer <= 0) {
      this.spawnLuckCoin();
      this.luckSpawnTimer = this.rollLuckSpawnInterval();
    }

    this.stepEffects(dt);

    if (this.toastTimer > 0) {
      this.toastTimer = Math.max(0, this.toastTimer - dt);
      if (this.toastTimer <= 0) {
        this.toastText = '';
      }
    }
  }

  public handleGlimeTap(): void {
    if (this.isPaused || this.isTimeUp) {
      return;
    }
    this.tapCount += 1;
    this.score += getSkinPointsPerTap(this.selectedSkin);
    this.timeLeft += BALANCE.GLIME_TAP_TIME_BONUS;
    this.onSfx?.('blop');
    this.glime.onCaught();
    this.spawnBomb();
  }

  public handleBombTap(bomb: BombEntity): void {
    if (this.isPaused || this.isTimeUp) {
      return;
    }
    const idx = this.bombs.indexOf(bomb);
    if (idx === -1) {
      return;
    }

    this.effects.push(new EffectBurst('explosion', bomb.x, bomb.y, this.rng));
    this.onSfx?.('boom');
    this.timeLeft -= BALANCE.BOMB_TAP_TIME_PENALTY;
    this.bombs.splice(idx, 1);

    if (this.timeLeft <= 0) {
      this.triggerTimeUp();
    }
  }

  public handleLuckTap(
    coin: LuckCoinEntity,
    forcedEffect?: LuckEffect,
    forcedBombRoll?: number,
  ): LuckEffect | null {
    if (this.isPaused || this.isTimeUp) {
      return null;
    }
    const idx = this.luckCoins.indexOf(coin);
    if (idx === -1) {
      return null;
    }

    this.onSfx?.('coin_pickup');
    this.effects.push(new EffectBurst('ring', coin.x, coin.y, this.rng));
    this.luckCoins.splice(idx, 1);

    const effect: LuckEffect =
      forcedEffect !== undefined
        ? forcedEffect
        : (Math.floor(this.rng() * 5) as LuckEffect);

    switch (effect) {
      case LuckEffect.BONUS_PTS: {
        const pts = this.nextBonusPts;
        this.score += pts;
        this.nextBonusPts += BALANCE.LUCK_BONUS_PTS_STEP;
        this.showToast(`+${pts} PTS!`);
        break;
      }
      case LuckEffect.MIN_BOMB: {
        let removedCount = 0;
        const remaining: BombEntity[] = [];
        for (const bomb of this.bombs) {
          const roll =
            forcedBombRoll !== undefined && forcedBombRoll >= 0
              ? forcedBombRoll
              : Math.floor(this.rng() * 4);
          if (bomb.variantIndex === roll) {
            removedCount += 1;
          } else {
            remaining.push(bomb);
          }
        }
        this.bombs = remaining;
        this.showToast(removedCount > 0 ? `-${removedCount} BOMBS!` : 'MIN BOMB!');
        break;
      }
      case LuckEffect.BONUS_TIME: {
        this.timeLeft += BALANCE.LUCK_BONUS_TIME;
        this.showToast(`+${Math.round(BALANCE.LUCK_BONUS_TIME)}s TIME!`);
        break;
      }
      case LuckEffect.GLIME_SLOW: {
        this.glime.applySlow();
        this.showToast('GLIME SLOWED!');
        break;
      }
      case LuckEffect.STOP_BOMB: {
        this.freezeTime = BALANCE.LUCK_FREEZE_DURATION;
        for (const bomb of this.bombs) {
          bomb.setFrozen(true);
        }
        this.showToast('BOMBS FROZEN!');
        break;
      }
    }

    return effect;
  }

  public handlePointerDown(x: number, y: number): 'luck' | 'glime' | 'bomb' | null {
    if (this.isPaused || this.isTimeUp) {
      return null;
    }

    // Priority: Luck coin -> Glime -> Bomb (favors player on overlaps).
    for (let i = this.luckCoins.length - 1; i >= 0; i -= 1) {
      const coin = this.luckCoins[i];
      if (coin && coin.containsPoint(x, y)) {
        this.handleLuckTap(coin);
        return 'luck';
      }
    }

    if (this.glime.containsPoint(x, y)) {
      this.handleGlimeTap();
      return 'glime';
    }

    for (let i = this.bombs.length - 1; i >= 0; i -= 1) {
      const bomb = this.bombs[i];
      if (bomb && bomb.containsPoint(x, y)) {
        this.handleBombTap(bomb);
        return 'bomb';
      }
    }

    return null;
  }

  public setPaused(paused: boolean): void {
    if (this.isTimeUp) {
      return;
    }
    this.isPaused = paused;
  }

  public spawnBomb(forcedVariant?: number): BombEntity {
    const startFrozen = BALANCE.FREEZE_NEWLY_SPAWNED_BOMBS && this.freezeTime > 0;
    const bomb = new BombEntity(this.arenaRect, startFrozen, forcedVariant, this.rng);
    this.bombs.push(bomb);
    return bomb;
  }

  public spawnLuckCoin(): LuckCoinEntity {
    const coin = new LuckCoinEntity(this.arenaRect, this.rng);
    this.luckCoins.push(coin);
    this.onSfx?.('coin_spawn');
    return coin;
  }

  private stepEffects(dt: number): void {
    if (dt <= 0) {
      return;
    }
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      const effect = this.effects[i];
      if (!effect) {
        continue;
      }
      effect.step(dt);
      if (effect.isDone) {
        this.effects.splice(i, 1);
      }
    }
  }

  private triggerTimeUp(): void {
    if (this.isTimeUp) {
      return;
    }
    this.timeLeft = 0;
    this.isTimeUp = true;
    this.isPaused = false;
    this.timeUpTimer = BALANCE.TIME_UP_DELAY;
    this.onSfx?.('timeout');
    this.onTimeUp?.();
  }

  private showToast(message: string): void {
    this.toastText = message;
    this.toastTimer = BALANCE.LUCK_TOAST_DURATION;
  }

  private rollLuckSpawnInterval(): number {
    return (
      BALANCE.LUCK_SPAWN_MIN +
      this.rng() * (BALANCE.LUCK_SPAWN_MAX - BALANCE.LUCK_SPAWN_MIN)
    );
  }
}
