// src/client/audio/bgMusic.ts
// Background music player — loops through your own audio files.
//
// HOW TO ADD MUSIC:
//   1. Create the folder:  public/music/
//   2. Drop in audio files (mp3 / ogg / m4a / wav).
//   3. List them in TRACKS below — or just name them track1, track2, track3.
//
// Files in public/ are copied to dist/client/ on build, so they ship with the app.

const TRACKS = [
  'music/Warm Midday Path.mp3',
  'music/Warm Midday Path-2.mp3',
];

class BgMusic {
  private audio: HTMLAudioElement | null = null;
  private trackIndex = 0;
  private playing = false;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;

  public muted = false;
  public volume = 0.15; // quiet by default — bg music should sit under SFX

  unlock(): void {
    if (this.playing || typeof window === 'undefined') return;
    this.playing = true;
    this.audio = new Audio();
    this.audio.preload = 'auto';
    this.audio.volume = this.muted ? 0 : this.volume;
    this.audio.addEventListener('ended', () => this.next());
    this.audio.addEventListener('error', () => this.next()); // skip missing files
    this.playCurrent();
  }

  private playCurrent(): void {
    if (!this.audio) return;
    const src = TRACKS[this.trackIndex % TRACKS.length];
    if (!src) return;
    this.audio.src = src;
    this.audio.load();
    void this.audio.play().catch(() => {
      // Autoplay may be blocked until a user gesture; unlock() is called from one.
      // If it still fails, wait for the next unlock attempt.
      this.playing = false;
    });
  }

  private next(): void {
    this.trackIndex += 1;
    this.playCurrent();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolume();
  }

  setVolume(volume: number): void {
    this.volume = volume;
    this.applyVolume();
  }

  private applyVolume(): void {
    if (!this.audio) return;
    const target = this.muted ? 0 : this.volume;
    // Short fade so mute/unmute doesn't click.
    const start = this.audio.volume;
    const steps = 10;
    let step = 0;
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    this.fadeTimer = setInterval(() => {
      step += 1;
      const t = step / steps;
      if (this.audio) {
        this.audio.volume = start + (target - start) * t;
      }
      if (step >= steps && this.fadeTimer) {
        clearInterval(this.fadeTimer);
        this.fadeTimer = null;
      }
    }, 30);
  }

  stop(): void {
    this.playing = false;
    if (this.fadeTimer) {
      clearInterval(this.fadeTimer);
      this.fadeTimer = null;
    }
    if (this.audio) {
      this.audio.pause();
      this.audio.src = '';
      this.audio = null;
    }
  }
}

export const bgMusic = new BgMusic();
