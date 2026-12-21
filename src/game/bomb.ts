import { BALANCE } from '../balance';
import type { Rect } from '../types';
import { DEFAULT_ARENA, pickDirection8 } from './glime';

const BOMB_HALF_W = 16;
const BOMB_HALF_H = 16;
const BOMB_VARIANT_COUNT = 4;

export class BombEntity {
  public variantIndex: number;
  public x = 0;
  public y = 0;
  public speed: number = BALANCE.BOMB_SPEED;
  public dirX = 1;
  public dirY = 0;
  public rotationDeg = 0;
  public isFrozen = false;
  public arena: Rect;

  private readonly rng: () => number;

  public constructor(
    arena: Rect = DEFAULT_ARENA,
    startFrozen = false,
    forcedVariant?: number,
    rng: () => number = Math.random,
  ) {
    this.arena = { ...arena };
    this.rng = rng;
    this.variantIndex =
      forcedVariant !== undefined && forcedVariant >= 0
        ? Math.max(0, Math.min(BOMB_VARIANT_COUNT - 1, Math.trunc(forcedVariant)))
        : Math.floor(this.rng() * BOMB_VARIANT_COUNT) % BOMB_VARIANT_COUNT;

    const [dx, dy] = pickDirection8(this.rng);
    this.dirX = dx;
    this.dirY = dy;
    this.rotationDeg = 0;
    this.setFrozen(startFrozen);
    this.relocateRandom();
  }

  public setFrozen(frozen: boolean): void {
    this.isFrozen = frozen;
    this.speed = frozen ? 0 : BALANCE.BOMB_SPEED;
  }

  public step(dt: number): void {
    if (dt <= 0) {
      return;
    }

    // Bombs continue spinning CCW (-150 deg/s) even while frozen (confirmed from bytecode).
    this.rotationDeg -= BALANCE.BOMB_SPIN_DEG_PER_SEC * dt;

    if (this.isFrozen || this.speed <= 0) {
      return;
    }

    this.x += this.dirX * this.speed * dt;
    this.y += this.dirY * this.speed * dt;
    this.clampAndBounce();
  }

  public relocateRandom(): void {
    const minX = this.arena.x + BOMB_HALF_W;
    const maxX = this.arena.x + this.arena.w - BOMB_HALF_W;
    const minY = this.arena.y + BOMB_HALF_H;
    const maxY = this.arena.y + this.arena.h - BOMB_HALF_H;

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
    return Math.hypot(px - this.x, py - this.y) <= BALANCE.BOMB_TAP_RADIUS;
  }

  public clampToArena(newArena: Rect): void {
    this.arena = { ...newArena };
    const minX = this.arena.x + BOMB_HALF_W;
    const maxX = this.arena.x + this.arena.w - BOMB_HALF_W;
    const minY = this.arena.y + BOMB_HALF_H;
    const maxY = this.arena.y + this.arena.h - BOMB_HALF_H;

    if (minX <= maxX) {
      this.x = Math.max(minX, Math.min(maxX, this.x));
    }
    if (minY <= maxY) {
      this.y = Math.max(minY, Math.min(maxY, this.y));
    }
  }

  private clampAndBounce(): void {
    const minX = this.arena.x + BOMB_HALF_W;
    const maxX = this.arena.x + this.arena.w - BOMB_HALF_W;
    const minY = this.arena.y + BOMB_HALF_H;
    const maxY = this.arena.y + this.arena.h - BOMB_HALF_H;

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
}
