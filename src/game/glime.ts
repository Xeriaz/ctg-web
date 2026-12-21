import { BALANCE } from '../balance';
import type { Rect } from '../types';

const DIAG = Math.SQRT1_2;

export const DIRECTIONS_8: readonly (readonly [number, number])[] = [
  [1, 0],
  [DIAG, -DIAG],
  [0, -1],
  [-DIAG, -DIAG],
  [-1, 0],
  [-DIAG, DIAG],
  [0, 1],
  [DIAG, DIAG],
] as const;

export const DEFAULT_ARENA: Rect = {
  x: 1,
  y: 41,
  w: 476,
  h: 716,
};

export function pickDirection8(rng: () => number): readonly [number, number] {
  const index = Math.floor(rng() * DIRECTIONS_8.length) % DIRECTIONS_8.length;
  return DIRECTIONS_8[index] ?? [1, 0];
}

export class GlimeEntity {
  public skinId: number;
  public x = 0;
  public y = 0;
  public speed: number;
  public dirX = 1;
  public dirY = 0;
  public isBlinking = false;
  public arena: Rect;

  private jukeTimer: number;
  private blinkTimer: number;
  private readonly halfW: number;
  private readonly halfH: number;
  private readonly rng: () => number;

  public constructor(
    skinId = 0,
    arena: Rect = DEFAULT_ARENA,
    rng: () => number = Math.random,
  ) {
    this.skinId = Math.max(0, Math.min(BALANCE.SKIN_COUNT - 1, Math.trunc(skinId)));
    this.arena = { ...arena };
    this.rng = rng;
    this.halfW = BALANCE.GLIME_HIT_W * 0.5;
    this.halfH = BALANCE.GLIME_HIT_H * 0.5;
    this.speed = BALANCE.GLIME_INITIAL_SPEED;
    this.jukeTimer = BALANCE.GLIME_JUKE_INTERVAL;
    this.blinkTimer = BALANCE.GLIME_OPEN_DURATION;
    this.isBlinking = false;
    this.pickRandomDirection();
    this.relocateRandom();
  }

  public step(dt: number): boolean {
    if (dt <= 0) {
      return false;
    }

    this.jukeTimer -= dt;
    while (this.jukeTimer <= 0) {
      this.jukeTimer += BALANCE.GLIME_JUKE_INTERVAL;
      this.pickRandomDirection();
    }

    this.blinkTimer -= dt;
    while (this.blinkTimer <= 0) {
      this.isBlinking = !this.isBlinking;
      this.blinkTimer += this.isBlinking
        ? BALANCE.GLIME_BLINK_DURATION
        : BALANCE.GLIME_OPEN_DURATION;
    }

    this.x += this.dirX * this.speed * dt;
    this.y += this.dirY * this.speed * dt;
    return this.clampAndBounce();
  }

  public relocateRandom(): void {
    const minX = this.arena.x + this.halfW;
    const maxX = this.arena.x + this.arena.w - this.halfW;
    const minY = this.arena.y + this.halfH;
    const maxY = this.arena.y + this.arena.h - this.halfH;

    this.x =
      minX < maxX
        ? minX + this.rng() * (maxX - minX)
        : this.arena.x + this.arena.w * 0.5;
    this.y =
      minY < maxY
        ? minY + this.rng() * (maxY - minY)
        : this.arena.y + this.arena.h * 0.5;
  }

  public onCaught(): void {
    this.relocateRandom();
    this.pickRandomDirection();
    this.speed += BALANCE.GLIME_SPEED_INCREMENT;
  }

  public applySlow(): void {
    this.speed *= BALANCE.LUCK_GLIME_SLOW_FACTOR;
  }

  public containsPoint(px: number, py: number): boolean {
    const hitW = Math.max(BALANCE.GLIME_HIT_W, BALANCE.MIN_TOUCH_TARGET_PX);
    const hitH = Math.max(BALANCE.GLIME_HIT_H, BALANCE.MIN_TOUCH_TARGET_PX);
    return (
      Math.abs(px - this.x) <= hitW * 0.5 &&
      Math.abs(py - this.y) <= hitH * 0.5
    );
  }

  public clampToArena(newArena: Rect): void {
    this.arena = { ...newArena };
    const minX = this.arena.x + this.halfW;
    const maxX = this.arena.x + this.arena.w - this.halfW;
    const minY = this.arena.y + this.halfH;
    const maxY = this.arena.y + this.arena.h - this.halfH;

    if (minX <= maxX) {
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }
    if (minY <= maxY) {
      this.y = Math.max(minY, Math.min(maxY, this.y));
    }
  }

  private clampAndBounce(): boolean {
    let didBounce = false;
    const minX = this.arena.x + this.halfW;
    const maxX = this.arena.x + this.arena.w - this.halfW;
    const minY = this.arena.y + this.halfH;
    const maxY = this.arena.y + this.arena.h - this.halfH;

    if (minX <= maxX) {
      if (this.x < minX) {
        this.x = minX;
        this.dirX = Math.abs(this.dirX);
        didBounce = true;
      } else if (this.x > maxX) {
        this.x = maxX;
        this.dirX = -Math.abs(this.dirX);
        didBounce = true;
      }
    }

    if (minY <= maxY) {
      if (this.y < minY) {
        this.y = minY;
        this.dirY = Math.abs(this.dirY);
        didBounce = true;
      } else if (this.y > maxY) {
        this.y = maxY;
        this.dirY = -Math.abs(this.dirY);
        didBounce = true;
      }
    }

    return didBounce;
  }

  private pickRandomDirection(): void {
    const [dx, dy] = pickDirection8(this.rng);
    this.dirX = dx;
    this.dirY = dy;
  }
}
