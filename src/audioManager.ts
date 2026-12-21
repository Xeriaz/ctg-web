import type { MusicTrack, SfxName } from './types';

const MUSIC_PATHS: Record<MusicTrack, string> = {
  intro: './assets/audio/music/intro.ogg',
  gameplay: './assets/audio/music/gameplay.ogg',
  shop: './assets/audio/music/shop.ogg',
  game_over: './assets/audio/music/game_over.ogg',
};

const SFX_PATHS: Record<SfxName, string> = {
  blop: './assets/audio/sfx/blop.wav',
  boom: './assets/audio/sfx/boom.wav',
  bounce: './assets/audio/sfx/bounce.wav',
  click: './assets/audio/sfx/click.wav',
  coin_spawn: './assets/audio/sfx/coin_spawn.wav',
  coin_pickup: './assets/audio/sfx/coin_pickup.wav',
  timeout: './assets/audio/sfx/timeout.wav',
};

const NORMAL_MUSIC_VOLUME = 1.0;
const DUCKED_MUSIC_VOLUME = 0.5;

type AudioContextCtor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextCtor | null {
  if (typeof globalThis === 'undefined') {
    return null;
  }
  const win = globalThis as unknown as {
    AudioContext?: AudioContextCtor;
    webkitAudioContext?: AudioContextCtor;
  };
  return win.AudioContext ?? win.webkitAudioContext ?? null;
}

export class AudioManager {
  private audioCtx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private readonly sfxBuffers = new Map<SfxName, AudioBuffer>();
  private readonly sfxLoading = new Map<SfxName, Promise<AudioBuffer | null>>();

  private readonly musicElements = new Map<MusicTrack, HTMLAudioElement>();
  private currentTrack: MusicTrack | null = null;
  private pendingTrack: MusicTrack | null = null;

  private unlocked = false;
  private muted = false;
  private ducked = false;

  public unlock(): void {
    this.unlocked = true;

    const ctx = this.ensureAudioContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore resume rejection if triggered outside a valid user gesture.
      });
    }

    this.preloadAllSfx();

    const trackToStart = this.pendingTrack ?? this.currentTrack;
    if (trackToStart && !this.muted) {
      const el = this.getOrCreateMusicElement(trackToStart);
      if (el && el.paused) {
        this.pendingTrack = null;
        this.tryPlayMusicElement(trackToStart, el);
      }
    }
  }

  public playMusic(track: MusicTrack): void {
    const existing = this.currentTrack ? this.musicElements.get(this.currentTrack) : null;
    if (this.currentTrack === track && existing && !existing.paused) {
      this.applyMusicVolume(existing);
      return;
    }

    if (this.currentTrack && this.currentTrack !== track && existing) {
      existing.pause();
      try {
        existing.currentTime = 0;
      } catch {
        // Ignore seek error before metadata loads.
      }
    }

    this.currentTrack = track;
    const el = this.getOrCreateMusicElement(track);
    if (!el) {
      this.pendingTrack = track;
      return;
    }

    this.applyMusicVolume(el);

    if (this.muted) {
      this.pendingTrack = track;
      el.pause();
      return;
    }

    this.pendingTrack = null;
    this.tryPlayMusicElement(track, el);
  }

  public stopMusic(): void {
    if (this.currentTrack) {
      const el = this.musicElements.get(this.currentTrack);
      if (el) {
        el.pause();
        try {
          el.currentTime = 0;
        } catch {
          // Ignore seek error before metadata loads.
        }
      }
    }
    this.currentTrack = null;
    this.pendingTrack = null;
  }

  public setMusicDucked(ducked: boolean): void {
    this.ducked = ducked;
    if (this.currentTrack) {
      const el = this.musicElements.get(this.currentTrack);
      if (el) {
        this.applyMusicVolume(el);
      }
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;

    if (this.sfxGain) {
      this.sfxGain.gain.value = muted ? 0 : 1;
    }

    if (this.currentTrack) {
      const el = this.musicElements.get(this.currentTrack);
      if (el) {
        this.applyMusicVolume(el);
        if (muted) {
          el.pause();
        } else if (this.unlocked) {
          this.pendingTrack = null;
          this.tryPlayMusicElement(this.currentTrack, el);
        } else {
          this.pendingTrack = this.currentTrack;
        }
      }
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playSfx(name: SfxName): void {
    if (this.muted) {
      return;
    }

    const ctx = this.ensureAudioContext();
    const buffer = this.sfxBuffers.get(name);
    if (ctx && this.sfxGain && buffer) {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      try {
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(this.sfxGain);
        source.start(0);
        return;
      } catch {
        // Fall through to HTMLAudio fallback.
      }
    } else if (ctx) {
      void this.loadSfxBuffer(name);
    }

    this.playSfxHtmlFallback(name);
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.audioCtx) {
      return this.audioCtx;
    }
    const Ctor = getAudioContextConstructor();
    if (!Ctor) {
      return null;
    }
    try {
      const ctx = new Ctor();
      const gain = ctx.createGain();
      gain.gain.value = this.muted ? 0 : 1;
      gain.connect(ctx.destination);
      this.audioCtx = ctx;
      this.sfxGain = gain;
      return ctx;
    } catch {
      return null;
    }
  }

  private preloadAllSfx(): void {
    if (!this.audioCtx) {
      return;
    }
    for (const name of Object.keys(SFX_PATHS) as SfxName[]) {
      void this.loadSfxBuffer(name);
    }
  }

  private loadSfxBuffer(name: SfxName): Promise<AudioBuffer | null> {
    const cached = this.sfxBuffers.get(name);
    if (cached) {
      return Promise.resolve(cached);
    }
    const inFlight = this.sfxLoading.get(name);
    if (inFlight) {
      return inFlight;
    }
    const ctx = this.audioCtx;
    if (!ctx || typeof fetch !== 'function') {
      return Promise.resolve(null);
    }

    const promise = fetch(SFX_PATHS[name])
      .then((res) => (res.ok ? res.arrayBuffer() : null))
      .then((arr) => (arr ? ctx.decodeAudioData(arr) : null))
      .then((decoded) => {
        if (decoded) {
          this.sfxBuffers.set(name, decoded);
        }
        return decoded;
      })
      .catch(() => null)
      .finally(() => {
        this.sfxLoading.delete(name);
      });

    this.sfxLoading.set(name, promise);
    return promise;
  }

  private playSfxHtmlFallback(name: SfxName): void {
    if (typeof Audio === 'undefined') {
      return;
    }
    try {
      const el = new Audio(SFX_PATHS[name]);
      el.volume = this.muted ? 0 : 1;
      void el.play().catch(() => {
        // Ignore autoplay rejection for fallback SFX.
      });
    } catch {
      // Ignore audio errors in non-browser environments.
    }
  }

  private getOrCreateMusicElement(track: MusicTrack): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') {
      return null;
    }
    let el = this.musicElements.get(track);
    if (!el) {
      el = new Audio(MUSIC_PATHS[track]);
      el.loop = true;
      el.preload = 'auto';
      this.musicElements.set(track, el);
    }
    return el;
  }

  private applyMusicVolume(el: HTMLAudioElement): void {
    el.muted = this.muted;
    el.volume = this.muted
      ? 0
      : this.ducked
        ? DUCKED_MUSIC_VOLUME
        : NORMAL_MUSIC_VOLUME;
  }

  private tryPlayMusicElement(track: MusicTrack, el: HTMLAudioElement): void {
    try {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        void playPromise.catch(() => {
          if (this.currentTrack === track) {
            this.pendingTrack = track;
          }
        });
      }
    } catch {
      if (this.currentTrack === track) {
        this.pendingTrack = track;
      }
    }
  }
}
