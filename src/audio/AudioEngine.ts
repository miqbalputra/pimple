/**
 * Procedural ASMR audio engine using Web Audio API.
 * All sounds are synthesized — no audio assets needed.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private squelchOsc: OscillatorNode | null = null;
  private squelchGain: GainNode | null = null;
  private squelchFilter: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private squelchActive = false;
  enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0.5;
        this.masterGain.connect(this.ctx.destination);
        this.noiseBuffer = this.createNoiseBuffer();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private createNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx) return null;
    const length = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  /** Unlock audio on first user interaction (browser autoplay policy). */
  unlock(): void {
    this.ensureContext();
  }

  /**
   * Pop sound — short filtered noise burst + sine thump.
   * Frequency/duration scale with pimple size.
   */
  playPop(frequency: number, duration: number, intensity = 1): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;

    // Noise burst (the "pop" texture)
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = frequency * 4;
    noiseFilter.Q.value = 2;
    const noiseGain = ctx.createGain();
    noiseGain.gain.setValueAtTime(0, now);
    noiseGain.gain.linearRampToValueAtTime(0.6 * intensity, now + 0.005);
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + duration + 0.05);

    // Sine thump (the "body" of the pop)
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(frequency, now);
    osc.frequency.exponentialRampToValueAtTime(frequency * 0.3, now + duration);
    const oscGain = ctx.createGain();
    oscGain.gain.setValueAtTime(0.5 * intensity, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + duration * 1.5);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration * 1.5 + 0.05);
  }

  /** Start the continuous squelch sound while sebum is extruding. */
  startSquelch(tone: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer || this.squelchActive) return;
    const now = ctx.currentTime;

    // Filtered noise for the "squelch" texture
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;

    this.squelchFilter = ctx.createBiquadFilter();
    this.squelchFilter.type = 'lowpass';
    this.squelchFilter.frequency.value = tone * 3;
    this.squelchFilter.Q.value = 5;

    this.squelchGain = ctx.createGain();
    this.squelchGain.gain.setValueAtTime(0, now);
    this.squelchGain.gain.linearRampToValueAtTime(0.08, now + 0.1);

    // LFO for the wet, rhythmic squelch texture
    this.squelchOsc = ctx.createOscillator();
    this.squelchOsc.type = 'sine';
    this.squelchOsc.frequency.value = 8;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = tone * 1.5;
    this.squelchOsc.connect(lfoGain);
    lfoGain.connect(this.squelchFilter.frequency);

    noise.connect(this.squelchFilter);
    this.squelchFilter.connect(this.squelchGain);
    this.squelchGain.connect(this.masterGain);

    noise.start(now);
    this.squelchOsc.start(now);
    this.squelchActive = true;

    // Store noise source for cleanup
    this.activeNoise = noise;
  }

  private activeNoise: AudioBufferSourceNode | null = null;

  /** Modulate squelch intensity based on extraction speed. */
  setSquelchIntensity(intensity: number): void {
    if (!this.ctx || !this.squelchGain || !this.squelchActive) return;
    const now = this.ctx.currentTime;
    this.squelchGain.gain.setTargetAtTime(
      Math.max(0.02, Math.min(0.2, intensity * 0.15)),
      now,
      0.05,
    );
  }

  /** Stop the squelch sound. */
  stopSquelch(): void {
    if (!this.ctx || !this.squelchActive) return;
    const now = this.ctx.currentTime;
    if (this.squelchGain) {
      this.squelchGain.gain.setTargetAtTime(0, now, 0.05);
    }
    const noise = this.activeNoise;
    const osc = this.squelchOsc;
    setTimeout(() => {
      try {
        noise?.stop();
        osc?.stop();
      } catch {
        // already stopped
      }
    }, 200);
    this.squelchActive = false;
    this.activeNoise = null;
    this.squelchOsc = null;
    this.squelchGain = null;
    this.squelchFilter = null;
  }

  /** Success chime — pleasant ascending arpeggio. */
  playSuccess(rating: string): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const baseFreq = rating === 'S' ? 523.25 : rating === 'A' ? 440 : 392;
    const notes =
      rating === 'S'
        ? [1, 1.25, 1.5, 2, 2.5]
        : rating === 'A'
          ? [1, 1.25, 1.5, 2]
          : [1, 1.25, 1.5];

    notes.forEach((mult, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = baseFreq * mult;
      const gain = ctx.createGain();
      const t = now + i * 0.08;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  /** Damage sound — low distorted thud. */
  playDamage(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(80, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.2);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 200;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  /** Break/rupture sound — descending snap. */
  playBreak(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = ctx.currentTime;
    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(800, now);
    filter.frequency.exponentialRampToValueAtTime(100, now + 0.15);
    filter.Q.value = 3;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    noise.start(now);
    noise.stop(now + 0.25);
  }

  /** UI click sound. */
  playClick(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 600;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  /** Coin earn sound. */
  playCoin(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    [988, 1319].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      const t = now + i * 0.07;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.08, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + 0.2);
    });
  }

  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.stopSquelch();
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      }
    } else if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(0.5, this.ctx.currentTime, 0.05);
    }
  }
}

/** Haptic feedback helper (mobile). */
export function haptic(pattern: number | number[]): void {
  try {
    if ('vibrate' in navigator) {
      navigator.vibrate(pattern);
    }
  } catch {
    // not supported
  }
}
