import { BALANCE } from '../balance';
import type { Rect } from '../types';
import { DEFAULT_ARENA, pickDirection8 } from './glime';

const COIN_HALF_W = 32;
const COIN_HALF_H = 32;
const ANIM_FPS = 30;
const ANIM_TOTAL_FRAMES = 39;

export type CoinSpriteKey = 'front' | 'edge' | 'back';

export class LuckCoinEntity {
  public x = 0;
  public y = 0;
  public speed: number;
  public dirX = 1;
  public dirY = 0;
  public remainingLifetime: number;
  public animFrame = 0;
  public isExpired = false;
  public arena: Rect;

  private jukeTimer: number;
  private animElapsed = 0;
  private readonly rng: () => number;

  public constructor(
    arena: Rect = DEFAULT_ARENA,
    rng: () => number = Math.random,
  ) {
    this.arena = { ...arena };
    this.rng = rng;
    this.speed = BALANCE.LUCK_SPEED;
    this.remainingLifetime = BALANCE.LUCK_LIFETIME;
    this.jukeTimer = BALANCE.LUCK_JUKE_INTERVAL;
    this.animElapsed = 0;
    this.animFrame = 0;
    this.isExpired = false;
    this.pickRandomDirection();
    this.relocateRandom();
  }

  public getSpriteKey(): CoinSpriteKey {
    if (this.animFrame <= 11) {
      return 'front';
    }
    if (this.animFrame <= 19) {
      return 'edge';
    }
    if (this.animFrame <= 31) {
      return 'back';
    }
    return 'edge';
  }

  public step(dt: number): boolean {
    if (this.isExpired) {
      return true;
    }
    if (dt <= 0) {
      return false;
    }

    this.remainingLifetime -= dt;
    if (this.remainingLifetime <= 0) {
      this.remainingLifetime = 0;
      this.isExpired = true;
      return true;
    }

    this.animElapsed += dt;
    this.animFrame = Math.floor(this.animElapsed * ANIM_FPS) % ANIM_TOTAL_FRAMES;

    this.jukeTimer -= dt;
    while (this.jukeTimer <= 0) {
      this.jukeTimer += BALANCE.LUCK_JUKE_INTERVAL;
      this.pickRandomDirection();
    }

    this.x += this.dirX * this.speed * dt;
    this.y += this.dirY * this.speed * dt;
    this.clampAndBounce();
    return false;
  }

  public relocateRandom(): void {
    const minX = this.arena.x + COIN_HALF_W;
    const maxX = this.arena.x + this.arena.w - COIN_HALF_W;
    const minY = this.arena.y + COIN_HALF_H;
    const maxY = this.arena.y + this.arena.h - COIN_HALF_H;

    this.x =
      minX < maxX
        ? minX + this.rng() * (maxX - minX)
        : this.arena.x + this.arena.w * 0.5;
    this.y =
      minY < maxY
        ? minY + this.rng() * (maxY - minY)
        : this.arena.y + this.arena.h * 0.5;
  }

  public containsPoint(px: number, py: number): boolean {
    return Math.hypot(px - this.x, py - this.y) <= BALANCE.LUCK_HIT_RADIUS;
  }

  public clampToArena(newArena: Rect): void {
    this.arena = { ...newArena };
    const minX = this.arena.x + COIN_HALF_W;
    const maxX = this.arena.x + this.arena.w - COIN_HALF_W;
    const minY = this.arena.y + COIN_HALF_H;
    const maxY = this.arena.y + this.arena.h - COIN_HALF_H;

    if (minX <= maxX) {
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }
    if (minY <= maxY) {
      this.y = Math.max(minY, Math.min(maxY, this.y));
    }
  }

  private clampAndBounce(): void {
    const minX = this.arena.x + COIN_HALF_W;
    const maxX = this.arena.x + this.arena.w - COIN_HALF_W;
    const minY = this.arena.y + COIN_HALF_H;
    const maxY = this.arena.y + this.arena.h - COIN_HALF_H;

    if (minX <= maxX) {
      if (this.x < minX) {
        this.x = minX;
        this.dirX = Math.abs(this.dirX);
      } else if (this.x > maxX) {
        this.x = maxX;
        this.dirX = -Math.abs(this.dirX);
      }
    }

    if (minY <= maxY) {
      if (this.y < minY) {
        this.y = minY;
        this.dirY = Math.abs(this.dirY);
      } else if (this.y > maxY) {
        this.y = maxY;
        this.dirY = -Math.abs(this.dirY);
      }
    }
  }

  private pickRandomDirection(): void {
    const [dx, dy] = pickDirection8(this.rng);
    this.dirX = dx;
    this.dirY = dy;
  }
}
