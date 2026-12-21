export type ScreenId = 'title' | 'main' | 'shop' | 'game_over';

export type MusicTrack = 'intro' | 'gameplay' | 'shop' | 'game_over';

export type SfxName =
  | 'blop'
  | 'boom'
  | 'bounce'
  | 'click'
  | 'coin_spawn'
  | 'coin_pickup'
  | 'timeout';

export enum LuckEffect {
  BONUS_PTS = 0,
  MIN_BOMB = 1,
  BONUS_TIME = 2,
  GLIME_SLOW = 3,
  STOP_BOMB = 4,
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface SkinDef {
  id: number;
  name: string;
  price: number;
  priceLabel: string;
  pointsPerTap: number;
  openPath: string;
  blinkPath: string;
}

export interface SaveData {
  scores: {
    highscore: number;
  };
  glimeid: {
    gid: number;
  };
  Money: {
    cash: number;
  };
  glimeskin: Record<string, number>;
}

export interface RoundResult {
  score: number;
  taps: number;
  isNewHighScore: boolean;
  cashAwarded: number;
}
