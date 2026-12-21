import { BALANCE, getSkin } from './balance';
import type { SaveData } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Access to localStorage can throw in restricted browser contexts.
  }
  return null;
}

function toNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.max(0, Math.floor(value));
}

export class SaveManager {
  public highScore = 0;
  public selectedSkin = 0;
  public cash = 0;
  public ownedSkins: boolean[] = [];

  private readonly storage: StorageLike | null;
  private readonly storageKey: string;
  private readonly listeners = new Set<() => void>();

  constructor(storage?: StorageLike | null, storageKey = 'ctg_savedata_v1') {
    this.storage = storage === undefined ? getBrowserLocalStorage() : storage;
    this.storageKey = storageKey;
    this.resetInMemory();
    this.load();
  }

  public resetInMemory(): void {
    this.highScore = 0;
    this.selectedSkin = 0;
    this.cash = 0;
    this.ownedSkins = Array.from({ length: BALANCE.SKIN_COUNT }, (_, i) => i === 0);
  }

  public load(): void {
    this.resetInMemory();
    if (!this.storage) {
      this.notify();
      return;
    }

    let raw: string | null = null;
    try {
      raw = this.storage.getItem(this.storageKey);
    } catch {
      this.notify();
      return;
    }

    if (!raw) {
      this.notify();
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.notify();
      return;
    }

    if (typeof parsed !== 'object' || parsed === null) {
      this.notify();
      return;
    }

    const data = parsed as Partial<SaveData>;

    if (data.scores && typeof data.scores === 'object') {
      this.highScore = toNonNegativeInt(data.scores.highscore, 0);
    }

    if (data.Money && typeof data.Money === 'object') {
      this.cash = toNonNegativeInt(data.Money.cash, 0);
    }

    this.ownedSkins[0] = true;
    const glimeskin =
      data.glimeskin && typeof data.glimeskin === 'object' ? data.glimeskin : null;
    for (let i = 1; i < BALANCE.SKIN_COUNT; i += 1) {
      const val = glimeskin ? glimeskin[`skinnr${i}`] : 0;
      this.ownedSkins[i] = typeof val === 'number' && Number.isFinite(val) && val !== 0;
    }

    let loadedGid = 0;
    if (data.glimeid && typeof data.glimeid === 'object') {
      const rawGid = toNonNegativeInt(data.glimeid.gid, 0);
      loadedGid = Math.min(BALANCE.SKIN_COUNT - 1, rawGid);
    }
    this.selectedSkin = this.ownedSkins[loadedGid] ? loadedGid : 0;

    this.notify();
  }

  public save(): void {
    if (!this.storage) {
      return;
    }
    try {
      this.storage.setItem(this.storageKey, JSON.stringify(this.toSaveData()));
    } catch {
      // Ignore storage quota or security errors gracefully.
    }
  }

  public isSkinOwned(id: number): boolean {
    if (!Number.isInteger(id) || id < 0 || id >= this.ownedSkins.length) {
      return false;
    }
    return this.ownedSkins[id];
  }

  public canAffordSkin(id: number): boolean {
    if (!Number.isInteger(id) || id < 0 || id >= BALANCE.SKIN_COUNT) {
      return false;
    }
    return this.cash >= getSkin(id).price;
  }

  public buySkin(id: number): boolean {
    if (!Number.isInteger(id) || id < 0 || id >= BALANCE.SKIN_COUNT) {
      return false;
    }
    if (this.isSkinOwned(id)) {
      return false;
    }
    const price = getSkin(id).price;
    if (this.cash < price) {
      return false;
    }
    this.cash -= price;
    this.ownedSkins[id] = true;
    this.selectedSkin = id;
    this.save();
    this.notify();
    return true;
  }

  public equipSkin(id: number): boolean {
    if (!Number.isInteger(id) || id < 0 || id >= BALANCE.SKIN_COUNT) {
      return false;
    }
    if (!this.isSkinOwned(id)) {
      return false;
    }
    this.selectedSkin = id;
    this.save();
    this.notify();
    return true;
  }

  public addCash(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) {
      return;
    }
    this.cash += Math.floor(amount);
    this.save();
    this.notify();
  }

  public updateHighScore(score: number): boolean {
    if (!Number.isFinite(score)) {
      return false;
    }
    const cleanScore = Math.max(0, Math.floor(score));
    if (cleanScore > this.highScore) {
      this.highScore = cleanScore;
      this.save();
      this.notify();
      return true;
    }
    return false;
  }

  public toSaveData(): SaveData {
    const glimeskin: Record<string, number> = {};
    for (let i = 1; i < BALANCE.SKIN_COUNT; i += 1) {
      glimeskin[`skinnr${i}`] = this.isSkinOwned(i) ? 1 : 0;
    }
    return {
      scores: {
        highscore: this.highScore,
      },
      glimeid: {
        gid: this.selectedSkin,
      },
      Money: {
        cash: this.cash,
      },
      glimeskin,
    };
  }

  public subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}
