export class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getCtx(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private tone(
    f0: number,
    f1: number,
    dur: number,
    type: OscillatorType = 'triangle',
    vol = 0.08,
    delay = 0
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(28, f1), now + dur);

    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  private noiseBurst(dur: number, vol = 0.09, filterFreq = 950, delay = 0): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * dur));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;

    const gain = ctx.createGain();
    const now = ctx.currentTime + delay;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  public playSelect(): void {
    this.tone(560, 820, 0.055, 'sine', 0.06);
  }

  public playWoodClack(heavy = false): void {
    // Crisp traditional Xiangqi wooden disc clack on rosewood board!
    this.tone(heavy ? 420 : 580, 140, heavy ? 0.11 : 0.075, 'triangle', heavy ? 0.18 : 0.12);
    this.noiseBurst(heavy ? 0.065 : 0.04, heavy ? 0.12 : 0.07, 1750);
  }

  public playHorseHop(): void {
    this.tone(320, 520, 0.09, 'sine', 0.08);
    this.tone(240, 130, 0.09, 'triangle', 0.09, 0.18);
  }

  public playChargeUp(): void {
    this.tone(260, 860, 0.22, 'sine', 0.06);
  }

  public playCannonBlast(): void {
    this.tone(160, 36, 0.36, 'sawtooth', 0.18);
    this.noiseBurst(0.32, 0.16, 420);
    this.tone(640, 180, 0.18, 'triangle', 0.08, 0.03);
  }

  public playCaptureClash(): void {
    this.tone(1420, 480, 0.18, 'sawtooth', 0.075);
    this.tone(190, 55, 0.24, 'triangle', 0.16);
    this.noiseBurst(0.13, 0.09, 1350);
  }

  public playHeavySlam(): void {
    this.tone(180, 38, 0.34, 'triangle', 0.2);
    this.noiseBurst(0.24, 0.13, 500);
  }

  public playCheck(): void {
    this.tone(520, 880, 0.16, 'triangle', 0.1);
    this.tone(880, 1180, 0.24, 'triangle', 0.1, 0.11);
  }

  public playVictory(): void {
    const notes = [523, 659, 784, 1046];
    notes.forEach((n, idx) => {
      this.tone(n, n * 1.02, 0.26, 'triangle', 0.1, idx * 0.12);
    });
  }
}
