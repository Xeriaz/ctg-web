import { BALANCE } from '../balance';

export type EffectKind = 'explosion' | 'ring';

export interface SparkParticle {
  readonly dirX: number;
  readonly dirY: number;
  readonly scale: number;
}

const SPARK_COUNT = 16;

export class EffectBurst {
  public readonly kind: EffectKind;
  public readonly x: number;
  public readonly y: number;
  public elapsed = 0;
  public readonly duration: number;
  public readonly sparks: readonly SparkParticle[];

  public constructor(
    kind: EffectKind,
    x: number,
    y: number,
    rng: () => number = Math.random,
  ) {
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.elapsed = 0;
    this.duration =
      kind === 'explosion'
        ? BALANCE.EF_EXPLOSION_DURATION
        : BALANCE.EF_RING_DURATION;

    if (kind === 'explosion') {
      const sparks: SparkParticle[] = [];
      for (let i = 0; i < SPARK_COUNT; i += 1) {
        const angle =
          ((Math.PI * 2 * i) / SPARK_COUNT) + (rng() * 0.24 - 0.12);
        sparks.push({
          dirX: Math.cos(angle),
          dirY: Math.sin(angle),
          scale: 0.65 + rng() * 0.5,
        });
      }
      this.sparks = sparks;
    } else {
      this.sparks = [];
    }
  }

  public get progress(): number {
    return Math.max(0, Math.min(1, this.elapsed / Math.max(this.duration, 0.001)));
  }

  public get isDone(): boolean {
    return this.elapsed >= this.duration;
  }

  public step(dt: number): void {
    if (dt <= 0) {
      return;
    }
    this.elapsed += dt;
  }
}
