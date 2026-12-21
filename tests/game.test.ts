import { describe, expect, it, vi } from 'vitest';
import { BALANCE, SKINS, getSkin, getSkinPointsPerTap } from '../src/balance';
import { GameEngine } from '../src/game/engine';
import { SaveManager, type StorageLike } from '../src/saveManager';
import { LuckEffect, type SfxName } from '../src/types';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string): string | null {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

function createSequenceRng(values: readonly number[]): () => number {
  let index = 0;
  return () => {
    const val = values[index % values.length] ?? 0.5;
    index += 1;
    return val;
  };
}

describe('Glime tap mechanics & scoring', () => {
  it('awards +10 points for skin 0 (gid=0), +2.0s time, +15 px/s speed, spawns a bomb, and relocates inside arenaRect', () => {
    const sfxPlayed: SfxName[] = [];
    const rng = createSequenceRng([0.2, 0.25, 0.35, 0.75, 0.85, 0.5, 0.4, 0.6]);
    const engine = new GameEngine(0, { onSfx: (name) => sfxPlayed.push(name) }, rng);

    const initialTime = engine.timeLeft;
    const initialSpeed = engine.glime.speed;
    const initialX = engine.glime.x;
    const initialY = engine.glime.y;

    expect(initialSpeed).toBe(BALANCE.GLIME_INITIAL_SPEED);
    expect(engine.bombs).toHaveLength(0);

    engine.handleGlimeTap();

    expect(engine.score).toBe(10);
    expect(engine.tapCount).toBe(1);
    expect(engine.timeLeft).toBeCloseTo(initialTime + BALANCE.GLIME_TAP_TIME_BONUS, 6);
    expect(engine.glime.speed).toBeCloseTo(initialSpeed + BALANCE.GLIME_SPEED_INCREMENT, 6);
    expect(engine.bombs).toHaveLength(1);
    expect(sfxPlayed).toContain('blop');

    // Glime relocated to a new point strictly within arenaRect (accounting for half hitbox).
    expect(engine.glime.x !== initialX || engine.glime.y !== initialY).toBe(true);
    const halfW = BALANCE.GLIME_HIT_W * 0.5;
    const halfH = BALANCE.GLIME_HIT_H * 0.5;
    expect(engine.glime.x).toBeGreaterThanOrEqual(engine.arenaRect.x + halfW);
    expect(engine.glime.x).toBeLessThanOrEqual(engine.arenaRect.x + engine.arenaRect.w - halfW);
    expect(engine.glime.y).toBeGreaterThanOrEqual(engine.arenaRect.y + halfH);
    expect(engine.glime.y).toBeLessThanOrEqual(engine.arenaRect.y + engine.arenaRect.h - halfH);

    // Spawned bomb is also strictly inside arenaRect.
    const spawnedBomb = engine.bombs[0]!;
    expect(spawnedBomb.x).toBeGreaterThanOrEqual(engine.arenaRect.x + 16);
    expect(spawnedBomb.x).toBeLessThanOrEqual(engine.arenaRect.x + engine.arenaRect.w - 16);
    expect(spawnedBomb.y).toBeGreaterThanOrEqual(engine.arenaRect.y + 16);
    expect(spawnedBomb.y).toBeLessThanOrEqual(engine.arenaRect.y + engine.arenaRect.h - 16);
  });

  it('awards +120 points per tap for skin 11 (gid=11) and matches 10*(gid+1) across all 12 skins', () => {
    for (let gid = 0; gid < BALANCE.SKIN_COUNT; gid += 1) {
      expect(getSkinPointsPerTap(gid)).toBe(10 * (gid + 1));
      expect(getSkin(gid).pointsPerTap).toBe(10 * (gid + 1));
    }

    const engine = new GameEngine(11, undefined, createSequenceRng([0.5]));
    engine.handleGlimeTap();
    expect(engine.score).toBe(120);
    engine.handleGlimeTap();
    expect(engine.score).toBe(240);
    expect(engine.tapCount).toBe(2);
    expect(engine.bombs).toHaveLength(2);
    expect(engine.glime.speed).toBeCloseTo(
      BALANCE.GLIME_INITIAL_SPEED + 2 * BALANCE.GLIME_SPEED_INCREMENT,
      6,
    );
  });
});

describe('Bomb tap penalty', () => {
  it('subtracts 25.0s from timeLeft, removes the bomb, spawns an explosion effect, and plays boom SFX', () => {
    const sfxPlayed: SfxName[] = [];
    const engine = new GameEngine(0, { onSfx: (name) => sfxPlayed.push(name) });
    const bombA = engine.spawnBomb(0);
    const bombB = engine.spawnBomb(1);
    const beforeTime = engine.timeLeft;

    engine.handleBombTap(bombA);

    expect(engine.timeLeft).toBeCloseTo(beforeTime - BALANCE.BOMB_TAP_TIME_PENALTY, 6);
    expect(engine.bombs).toEqual([bombB]);
    expect(sfxPlayed).toContain('boom');
    expect(engine.effects.some((e) => e.kind === 'explosion')).toBe(true);
    expect(engine.isTimeUp).toBe(false);
  });

  it('triggers time-up when bomb penalty drops timeLeft to 0 or below', () => {
    const onTimeUp = vi.fn();
    const sfxPlayed: SfxName[] = [];
    const engine = new GameEngine(0, {
      onTimeUp,
      onSfx: (name) => sfxPlayed.push(name),
    });
    engine.timeLeft = 20;
    const bomb = engine.spawnBomb(2);

    engine.handleBombTap(bomb);

    expect(engine.timeLeft).toBe(0);
    expect(engine.isTimeUp).toBe(true);
    expect(engine.bombs).toHaveLength(0);
    expect(onTimeUp).toHaveBeenCalledTimes(1);
    expect(sfxPlayed).toContain('boom');
    expect(sfxPlayed).toContain('timeout');
  });
});

describe('Bat-coin (LuckEffect) outcomes', () => {
  it('BONUS_PTS awards +50 on first trigger and +55 on second trigger (+5 escalation)', () => {
    const sfxPlayed: SfxName[] = [];
    const engine = new GameEngine(0, { onSfx: (name) => sfxPlayed.push(name) });

    const coin1 = engine.spawnLuckCoin();
    const effect1 = engine.handleLuckTap(coin1, LuckEffect.BONUS_PTS);
    expect(effect1).toBe(LuckEffect.BONUS_PTS);
    expect(engine.score).toBe(50);
    expect(engine.nextBonusPts).toBe(55);
    expect(engine.luckCoins).toHaveLength(0);
    expect(sfxPlayed).toContain('coin_pickup');
    expect(engine.effects.some((e) => e.kind === 'ring')).toBe(true);

    const coin2 = engine.spawnLuckCoin();
    const effect2 = engine.handleLuckTap(coin2, LuckEffect.BONUS_PTS);
    expect(effect2).toBe(LuckEffect.BONUS_PTS);
    expect(engine.score).toBe(105);
    expect(engine.nextBonusPts).toBe(60);
  });

  it('MIN_BOMB removes matching bomb variants and keeps non-matching variants', () => {
    const engine = new GameEngine(0);
    const b0 = engine.spawnBomb(0);
    const b1a = engine.spawnBomb(1);
    const b1b = engine.spawnBomb(1);
    const b2 = engine.spawnBomb(2);
    const b3 = engine.spawnBomb(3);
    const coin = engine.spawnLuckCoin();

    const effect = engine.handleLuckTap(coin, LuckEffect.MIN_BOMB, 1);

    expect(effect).toBe(LuckEffect.MIN_BOMB);
    expect(engine.bombs).toEqual([b0, b2, b3]);
    expect(engine.bombs).not.toContain(b1a);
    expect(engine.bombs).not.toContain(b1b);
  });

  it('BONUS_TIME adds +10.0s to timer', () => {
    const engine = new GameEngine(0);
    const before = engine.timeLeft;
    const coin = engine.spawnLuckCoin();

    const effect = engine.handleLuckTap(coin, LuckEffect.BONUS_TIME);

    expect(effect).toBe(LuckEffect.BONUS_TIME);
    expect(engine.timeLeft).toBeCloseTo(before + 10.0, 6);
  });

  it('GLIME_SLOW halves Glime speed', () => {
    const engine = new GameEngine(0);
    engine.glime.speed = 210;
    const coin = engine.spawnLuckCoin();

    const effect = engine.handleLuckTap(coin, LuckEffect.GLIME_SLOW);

    expect(effect).toBe(LuckEffect.GLIME_SLOW);
    expect(engine.glime.speed).toBeCloseTo(105, 6);
  });

  it('STOP_BOMB sets freezeTime = 10.0, freezes existing & newly spawned bombs, and unfreezes after 10.1s', () => {
    const engine = new GameEngine(0);
    const existingBomb = engine.spawnBomb(0);
    const coin = engine.spawnLuckCoin();

    const effect = engine.handleLuckTap(coin, LuckEffect.STOP_BOMB);

    expect(effect).toBe(LuckEffect.STOP_BOMB);
    expect(engine.freezeTime).toBeCloseTo(10.0, 6);
    expect(existingBomb.isFrozen).toBe(true);
    expect(existingBomb.speed).toBe(0);

    // Newly spawned bomb during active freeze also starts frozen.
    const newlySpawnedBomb = engine.spawnBomb(2);
    expect(newlySpawnedBomb.isFrozen).toBe(true);
    expect(newlySpawnedBomb.speed).toBe(0);

    // Frozen bombs stay in place while spinning CCW.
    const startX = existingBomb.x;
    const startY = existingBomb.y;
    const startRot = existingBomb.rotationDeg;
    engine.tick(1.0);
    expect(existingBomb.x).toBe(startX);
    expect(existingBomb.y).toBe(startY);
    expect(existingBomb.rotationDeg).toBeCloseTo(
      startRot - BALANCE.BOMB_SPIN_DEG_PER_SEC * 1.0,
      6,
    );
    expect(existingBomb.isFrozen).toBe(true);
    expect(newlySpawnedBomb.isFrozen).toBe(true);

    // Advance remaining 9.1s (total 10.1s) -> freeze expires and all bombs unfreeze.
    engine.tick(9.1);
    expect(engine.freezeTime).toBe(0);
    expect(existingBomb.isFrozen).toBe(false);
    expect(existingBomb.speed).toBe(BALANCE.BOMB_SPEED);
    expect(newlySpawnedBomb.isFrozen).toBe(false);
    expect(newlySpawnedBomb.speed).toBe(BALANCE.BOMB_SPEED);
  });
});

describe('Pointer hit priority (Luck -> Glime -> Bomb)', () => {
  it('prioritizes Luck coin over Glime and Bomb when all three overlap at the tap coordinate', () => {
    const engine = new GameEngine(0, undefined, createSequenceRng([0.5]));
    const px = 240;
    const py = 400;

    engine.glime.x = px;
    engine.glime.y = py;

    const bomb = engine.spawnBomb(0);
    bomb.x = px;
    bomb.y = py;

    const coin = engine.spawnLuckCoin();
    coin.x = px;
    coin.y = py;

    // 1. Overlapping Luck + Glime + Bomb -> Luck wins.
    const hit1 = engine.handlePointerDown(px, py);
    expect(hit1).toBe('luck');
    expect(engine.luckCoins).toHaveLength(0);
    expect(engine.tapCount).toBe(0);
    expect(engine.bombs).toHaveLength(1);

    // 2. Overlapping Glime + Bomb -> Glime wins (relocates Glime & spawns a 2nd bomb).
    const hit2 = engine.handlePointerDown(px, py);
    expect(hit2).toBe('glime');
    expect(engine.tapCount).toBe(1);
    expect(engine.bombs).toHaveLength(2);

    // Move Glime and newly spawned bomb away so only original bomb remains at (px, py).
    engine.glime.x = 100;
    engine.glime.y = 120;
    engine.bombs[1]!.x = 100;
    engine.bombs[1]!.y = 200;

    // 3. Only Bomb at (px, py) -> Bomb hit.
    const hit3 = engine.handlePointerDown(px, py);
    expect(hit3).toBe('bomb');
    expect(engine.bombs).toHaveLength(1);

    // 4. Empty space -> null.
    const hit4 = engine.handlePointerDown(420, 700);
    expect(hit4).toBeNull();
  });
});

describe('Pause & resume and round completion', () => {
  it('freezes timer and entity simulation while paused, and resumes cleanly', () => {
    const engine = new GameEngine(0, undefined, createSequenceRng([0.0]));
    engine.glime.x = 200;
    engine.glime.y = 300;
    engine.glime.dirX = 1;
    engine.glime.dirY = 0;

    const bomb = engine.spawnBomb(0);
    bomb.x = 150;
    bomb.y = 350;
    bomb.dirX = 0;
    bomb.dirY = 1;

    const coin = engine.spawnLuckCoin();
    coin.x = 260;
    coin.y = 450;
    coin.dirX = -1;
    coin.dirY = 0;

    engine.setPaused(true);
    expect(engine.isPaused).toBe(true);

    const pausedTime = engine.timeLeft;
    const pausedGlimeX = engine.glime.x;
    const pausedBombY = bomb.y;
    const pausedBombRot = bomb.rotationDeg;
    const pausedCoinX = coin.x;
    const pausedCoinLife = coin.remainingLifetime;

    // Taps and ticks do nothing while paused.
    expect(engine.handlePointerDown(coin.x, coin.y)).toBeNull();
    engine.tick(3.0);

    expect(engine.timeLeft).toBe(pausedTime);
    expect(engine.glime.x).toBe(pausedGlimeX);
    expect(bomb.y).toBe(pausedBombY);
    expect(bomb.rotationDeg).toBe(pausedBombRot);
    expect(coin.x).toBe(pausedCoinX);
    expect(coin.remainingLifetime).toBe(pausedCoinLife);

    // Resume and verify simulation advances cleanly.
    engine.setPaused(false);
    expect(engine.isPaused).toBe(false);
    engine.tick(0.25);

    expect(engine.timeLeft).toBeCloseTo(pausedTime - 0.25, 6);
    expect(engine.glime.x).toBeGreaterThan(pausedGlimeX);
    expect(bomb.y).toBeGreaterThan(pausedBombY);
    expect(bomb.rotationDeg).toBeLessThan(pausedBombRot);
    expect(coin.x).toBeLessThan(pausedCoinX);
    expect(coin.remainingLifetime).toBeCloseTo(pausedCoinLife - 0.25, 6);
  });

  it('invokes onRoundComplete after TIME_UP_DELAY once round timer expires', () => {
    const onTimeUp = vi.fn();
    const onRoundComplete = vi.fn();
    const engine = new GameEngine(2, { onTimeUp, onRoundComplete });
    engine.handleGlimeTap(); // score = 30, tapCount = 1
    engine.timeLeft = 0.5;

    engine.tick(0.6);
    expect(engine.isTimeUp).toBe(true);
    expect(engine.roundFinished).toBe(false);
    expect(onTimeUp).toHaveBeenCalledTimes(1);
    expect(onRoundComplete).not.toHaveBeenCalled();

    engine.tick(BALANCE.TIME_UP_DELAY + 0.05);
    expect(engine.roundFinished).toBe(true);
    expect(onRoundComplete).toHaveBeenCalledTimes(1);
    expect(onRoundComplete).toHaveBeenCalledWith(30, 1);
  });
});

describe('SaveManager shop buy/equip logic & persistence schema', () => {
  it('enforces skin 0 always owned, rejects insufficient funds, deducts & auto-equips on buy, and re-equips owned skins for 0 cash', () => {
    const storage = createMemoryStorage();
    const save = new SaveManager(storage);

    expect(save.isSkinOwned(0)).toBe(true);
    expect(save.selectedSkin).toBe(0);
    expect(save.isSkinOwned(1)).toBe(false);
    expect(save.cash).toBe(0);

    // Cannot equip unowned skin or buy without sufficient funds.
    expect(save.equipSkin(1)).toBe(false);
    expect(save.canAffordSkin(1)).toBe(false);
    expect(save.buySkin(1)).toBe(false);
    expect(save.isSkinOwned(1)).toBe(false);
    expect(save.selectedSkin).toBe(0);

    // Add cash just below skin 1 price (2500).
    save.addCash(2499);
    expect(save.canAffordSkin(1)).toBe(false);
    expect(save.buySkin(1)).toBe(false);
    expect(save.cash).toBe(2499);

    // Add enough cash to buy skin 1 (2500) and skin 2 (5000) with change left.
    save.addCash(5501); // cash = 8000
    expect(save.canAffordSkin(1)).toBe(true);
    expect(save.buySkin(1)).toBe(true);
    expect(save.cash).toBe(8000 - SKINS[1]!.price);
    expect(save.isSkinOwned(1)).toBe(true);
    expect(save.selectedSkin).toBe(1);

    // Buying an already owned skin returns false and does not deduct cash.
    const cashAfterBuy1 = save.cash;
    expect(save.buySkin(1)).toBe(false);
    expect(save.cash).toBe(cashAfterBuy1);

    // Buy skin 2 (5000).
    expect(save.buySkin(2)).toBe(true);
    expect(save.cash).toBe(cashAfterBuy1 - SKINS[2]!.price);
    expect(save.isSkinOwned(2)).toBe(true);
    expect(save.selectedSkin).toBe(2);

    // Re-equipping owned skins (0 and 1) costs 0 cash.
    const cashAfterBuy2 = save.cash;
    expect(save.equipSkin(0)).toBe(true);
    expect(save.selectedSkin).toBe(0);
    expect(save.cash).toBe(cashAfterBuy2);

    expect(save.equipSkin(1)).toBe(true);
    expect(save.selectedSkin).toBe(1);
    expect(save.cash).toBe(cashAfterBuy2);
  });

  it('round-trips save -> reload with exact JSON schema keys (scores.highscore, glimeid.gid, Money.cash, glimeskin.skinnr1..11)', () => {
    const storage = createMemoryStorage();
    const key = 'test_ctg_save';

    const writer = new SaveManager(storage, key);
    writer.addCash(50000);
    expect(writer.buySkin(1)).toBe(true); // -2500 -> 47500
    expect(writer.buySkin(11)).toBe(true); // -44000 -> 3500
    expect(writer.updateHighScore(4200)).toBe(true);
    expect(writer.updateHighScore(1500)).toBe(false); // lower score ignored
    writer.save();

    const raw = storage.getItem(key);
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!) as Record<string, unknown>;

    // Verify exact top-level and nested schema keys matching original savedata.ini.
    expect(Object.keys(parsed).sort()).toEqual(['Money', 'glimeid', 'glimeskin', 'scores']);
    expect(parsed.scores).toEqual({ highscore: 4200 });
    expect(parsed.glimeid).toEqual({ gid: 11 });
    expect(parsed.Money).toEqual({ cash: 3500 });

    const expectedGlimeskin: Record<string, number> = {};
    for (let i = 1; i <= 11; i += 1) {
      expectedGlimeskin[`skinnr${i}`] = i === 1 || i === 11 ? 1 : 0;
    }
    expect(parsed.glimeskin).toEqual(expectedGlimeskin);

    // Reload into a fresh SaveManager instance and verify full fidelity.
    const reader = new SaveManager(storage, key);
    expect(reader.highScore).toBe(4200);
    expect(reader.selectedSkin).toBe(11);
    expect(reader.cash).toBe(3500);
    expect(reader.isSkinOwned(0)).toBe(true);
    expect(reader.isSkinOwned(1)).toBe(true);
    expect(reader.isSkinOwned(11)).toBe(true);
    for (let i = 2; i <= 10; i += 1) {
      expect(reader.isSkinOwned(i)).toBe(false);
    }
  });

  it('recovers gracefully from missing or corrupt storage data', () => {
    const storage = createMemoryStorage();
    storage.setItem('corrupt_key', '{not valid json!!!');

    const save = new SaveManager(storage, 'corrupt_key');
    expect(save.highScore).toBe(0);
    expect(save.selectedSkin).toBe(0);
    expect(save.cash).toBe(0);
    expect(save.isSkinOwned(0)).toBe(true);
    expect(save.isSkinOwned(1)).toBe(false);
  });
});
