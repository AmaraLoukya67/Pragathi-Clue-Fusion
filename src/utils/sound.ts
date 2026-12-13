class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(val: boolean): void {
    this.muted = val;
  }

  private playTone(freq: number, durationSec: number, type: OscillatorType, volume = 0.06, delaySec = 0): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  public click(): void {
    this.playTone(640, 0.06, 'sine', 0.045);
  }

  public clueReveal(index: number): void {
    const notes = [440, 523.25, 587.33, 659.25];
    this.playTone(notes[index % notes.length], 0.11, 'triangle', 0.04);
  }

  public submit(): void {
    this.playTone(523.25, 0.12, 'sine', 0.055, 0);
    this.playTone(783.99, 0.18, 'sine', 0.055, 0.08);
  }

  public skip(): void {
    this.playTone(392, 0.1, 'triangle', 0.04, 0);
    this.playTone(311, 0.14, 'triangle', 0.04, 0.07);
  }

  public tickWarn(): void {
    this.playTone(880, 0.05, 'square', 0.025);
  }

  public error(): void {
    this.playTone(220, 0.14, 'sawtooth', 0.04, 0);
    this.playTone(174, 0.18, 'sawtooth', 0.04, 0.1);
  }

  public victory(): void {
    const chord = [523.25, 659.25, 783.99, 1046.5];
    chord.forEach((freq, i) => {
      this.playTone(freq, 0.32, 'triangle', 0.055, i * 0.09);
    });
  }
}

export const soundFX = new SoundEngine();
