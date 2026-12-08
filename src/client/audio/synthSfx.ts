// src/client/audio/synthSfx.ts
class SynthSfx {
  private ctx: AudioContext | null = null;
  public muted = false;
  public volume = 0.8;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  unlock(): void {
    this.ensureContext();
  }

  playTone(freq: number, duration: number, type: OscillatorType = 'triangle', gainVal = 0.08, endFreq?: number): void {
    const ctx = this.ensureContext();
    if (!ctx || this.volume <= 0) return;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), ctx.currentTime + duration);
    }

    const peak = Math.max(0.0001, gainVal * this.volume);
    gain.gain.setValueAtTime(peak, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  switchOn(): void {
    this.playTone(520, 0.11, 'sine', 0.09, 780);
  }

  orbCollect(): void {
    this.playTone(880, 0.09, 'sine', 0.07, 1180);
  }

  loopReset(): void {
    this.playTone(340, 0.18, 'triangle', 0.08, 170);
  }

  dash(): void {
    this.playTone(260, 0.14, 'sawtooth', 0.06, 620);
  }

  laserZap(): void {
    this.playTone(150, 0.22, 'sawtooth', 0.1, 65);
  }

  roomClear(): void {
    this.playTone(440, 0.12, 'triangle', 0.09);
    setTimeout(() => this.playTone(660, 0.2, 'triangle', 0.09), 90);
  }
}

export const sfx = new SynthSfx();