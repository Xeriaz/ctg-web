import type { SkinDef } from './types';

export const BALANCE = {
  VIRTUAL_WIDTH: 480,
  VIRTUAL_HEIGHT: 800,
  ARENA_WIDTH: 480,
  ARENA_HEIGHT: 720,
  ARENA_TOP: 40,
  MAIN_BG_COLOR: '#0080FF',
  ROUND_DURATION: 60.0,
  LOW_TIME_THRESHOLD: 10.0,
  TIMER_TICK_RATE: 1.0,
  TIME_UP_DELAY: 1.2,
  GLIME_INITIAL_SPEED: 150.0,
  GLIME_SPEED_INCREMENT: 15.0,
  GLIME_JUKE_INTERVAL: 0.5,
  GLIME_OPEN_DURATION: 1.0,
  GLIME_BLINK_DURATION: 0.5,
  GLIME_TAP_TIME_BONUS: 2.0,
  GLIME_BASE_POINTS_PER_SKIN: 10,
  GLIME_HIT_W: 80.0,
  GLIME_HIT_H: 64.0,
  BOMB_SPEED: 120.0,
  BOMB_SPIN_DEG_PER_SEC: 150.0,
  BOMB_TAP_TIME_PENALTY: 25.0,
  BOMB_TAP_RADIUS: 26.0,
  FREEZE_NEWLY_SPAWNED_BOMBS: true,
  LUCK_SPAWN_MIN: 15.0,
  LUCK_SPAWN_MAX: 30.0,
  LUCK_LIFETIME: 5.0,
  LUCK_SPEED: 150.0,
  LUCK_JUKE_INTERVAL: 2.0,
  LUCK_HIT_RADIUS: 36.0,
  LUCK_BONUS_PTS_INITIAL: 50,
  LUCK_BONUS_PTS_STEP: 5,
  LUCK_BONUS_TIME: 10.0,
  LUCK_GLIME_SLOW_FACTOR: 0.5,
  LUCK_FREEZE_DURATION: 10.0,
  LUCK_TOAST_DURATION: 1.2,
  EF_EXPLOSION_DURATION: 0.45,
  EF_RING_DURATION: 0.35,
  CLAMP_SPAWNS_TO_ARENA: true,
  MIN_TOUCH_TARGET_PX: 64.0,
  SKINS_PER_PAGE: 6,
  SKIN_COUNT: 12,
} as const;

export const SKINS: readonly SkinDef[] = [
  {
    id: 0,
    name: 'Classic Blue',
    price: 0,
    priceLabel: 'Owned',
    pointsPerTap: 10,
    openPath: './assets/sprites/glime/open_00_blue.png',
    blinkPath: './assets/sprites/glime/blink_00_blue.png',
  },
  {
    id: 1,
    name: 'Lime',
    price: 2500,
    priceLabel: '2500',
    pointsPerTap: 20,
    openPath: './assets/sprites/glime/open_01_lime.png',
    blinkPath: './assets/sprites/glime/blink_01_lime.png',
  },
  {
    id: 2,
    name: 'Crimson',
    price: 5000,
    priceLabel: '5000',
    pointsPerTap: 30,
    openPath: './assets/sprites/glime/open_02_red.png',
    blinkPath: './assets/sprites/glime/blink_02_red.png',
  },
  {
    id: 3,
    name: 'Emerald',
    price: 10000,
    priceLabel: '10k',
    pointsPerTap: 40,
    openPath: './assets/sprites/glime/open_03_green.png',
    blinkPath: './assets/sprites/glime/blink_03_green.png',
  },
  {
    id: 4,
    name: 'Teal',
    price: 14000,
    priceLabel: '14k',
    pointsPerTap: 50,
    openPath: './assets/sprites/glime/open_04_teal.png',
    blinkPath: './assets/sprites/glime/blink_04_teal.png',
  },
  {
    id: 5,
    name: 'Sky',
    price: 18000,
    priceLabel: '18k',
    pointsPerTap: 60,
    openPath: './assets/sprites/glime/open_05_sky.png',
    blinkPath: './assets/sprites/glime/blink_05_sky.png',
  },
  {
    id: 6,
    name: 'Purple',
    price: 23000,
    priceLabel: '23k',
    pointsPerTap: 70,
    openPath: './assets/sprites/glime/open_06_purple.png',
    blinkPath: './assets/sprites/glime/blink_06_purple.png',
  },
  {
    id: 7,
    name: 'Cyan',
    price: 26000,
    priceLabel: '26k',
    pointsPerTap: 80,
    openPath: './assets/sprites/glime/open_07_cyan.png',
    blinkPath: './assets/sprites/glime/blink_07_cyan.png',
  },
  {
    id: 8,
    name: 'Neon',
    price: 30000,
    priceLabel: '30k',
    pointsPerTap: 90,
    openPath: './assets/sprites/glime/open_08_neon.png',
    blinkPath: './assets/sprites/glime/blink_08_neon.png',
  },
  {
    id: 9,
    name: 'Superglime',
    price: 34000,
    priceLabel: '34k',
    pointsPerTap: 100,
    openPath: './assets/sprites/glime/open_09_superglime.png',
    blinkPath: './assets/sprites/glime/blink_09_superglime.png',
  },
  {
    id: 10,
    name: 'Batglime',
    price: 38000,
    priceLabel: '38k',
    pointsPerTap: 110,
    openPath: './assets/sprites/glime/open_10_batglime.png',
    blinkPath: './assets/sprites/glime/blink_10_batglime.png',
  },
  {
    id: 11,
    name: 'Joker',
    price: 44000,
    priceLabel: '44k',
    pointsPerTap: 120,
    openPath: './assets/sprites/glime/open_11_joker.png',
    blinkPath: './assets/sprites/glime/blink_11_joker.png',
  },
];

function clampSkinId(skinId: number): number {
  if (!Number.isFinite(skinId)) {
    return 0;
  }
  const intId = Math.trunc(skinId);
  if (intId < 0) return 0;
  if (intId >= BALANCE.SKIN_COUNT) return BALANCE.SKIN_COUNT - 1;
  return intId;
}

export function getSkin(skinId: number): SkinDef {
  return SKINS[clampSkinId(skinId)];
}

export function getSkinPointsPerTap(skinId: number): number {
  const idx = clampSkinId(skinId);
  return BALANCE.GLIME_BASE_POINTS_PER_SKIN * (idx + 1);
}
