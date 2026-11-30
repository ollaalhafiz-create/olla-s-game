/**
 * Procedural Web Audio synthesizer for motorcycle engine, wind/gravel, jump, landing, and crash SFX.
 * Zero external audio files — 100% Web Audio API.
 */
export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private oscPrimary: OscillatorNode | null = null;
  private oscSub: OscillatorNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private crowdSource: AudioBufferSourceNode | null = null;
  private crowdAmbienceGain: GainNode | null = null;
  private crowdLfo: OscillatorNode | null = null;

  private muted = false;
  private initialized = false;

  public unlock(): void {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : 0.45;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Engine harmonic stack: sawtooth + triangle sub through a dynamic lowpass
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 340;
      engineFilter.Q.value = 2.4;

      const engineGain = ctx.createGain();
      engineGain.gain.value = 0.0;

      const oscPrimary = ctx.createOscillator();
      oscPrimary.type = 'sawtooth';
      oscPrimary.frequency.value = 58;

      const oscSub = ctx.createOscillator();
      oscSub.type = 'triangle';
      oscSub.frequency.value = 29;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.65;

      oscPrimary.connect(engineFilter);
      oscSub.connect(subGain);
      subGain.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(master);

      oscPrimary.start();
      oscSub.start();

      this.engineFilter = engineFilter;
      this.engineGain = engineGain;
      this.oscPrimary = oscPrimary;
      this.oscSub = oscSub;

      // Shared white-noise buffer for wind, gravel, and impacts
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      this.noiseBuffer = noiseBuffer;

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;
      noiseSource.loop = true;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'bandpass';
      noiseFilter.frequency.value = 600;
      noiseFilter.Q.value = 0.9;

      const noiseGain = ctx.createGain();
      noiseGain.gain.value = 0;

      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(master);
      noiseSource.start();

      this.noiseSource = noiseSource;
      this.noiseFilter = noiseFilter;
      this.noiseGain = noiseGain;

      // Continuous stadium crowd murmur/cheer loop modulated by proximity to fans
      const crowdSource = ctx.createBufferSource();
      crowdSource.buffer = noiseBuffer;
      crowdSource.loop = true;

      const crowdLow = ctx.createBiquadFilter();
      crowdLow.type = 'bandpass';
      crowdLow.frequency.value = 640;
      crowdLow.Q.value = 1.9;

      const crowdHigh = ctx.createBiquadFilter();
      crowdHigh.type = 'bandpass';
      crowdHigh.frequency.value = 1480;
      crowdHigh.Q.value = 2.2;

      const crowdAmbienceGain = ctx.createGain();
      crowdAmbienceGain.gain.value = 0;

      const crowdLfo = ctx.createOscillator();
      crowdLfo.type = 'sine';
      crowdLfo.frequency.value = 2.6;
      const crowdLfoGain = ctx.createGain();
      crowdLfoGain.gain.value = 180;
      crowdLfo.connect(crowdLfoGain);
      crowdLfoGain.connect(crowdHigh.frequency);

      crowdSource.connect(crowdLow);
      crowdSource.connect(crowdHigh);
      crowdLow.connect(crowdAmbienceGain);
      crowdHigh.connect(crowdAmbienceGain);
      crowdAmbienceGain.connect(master);
      crowdSource.start();
      crowdLfo.start();

      this.crowdSource = crowdSource;
      this.crowdAmbienceGain = crowdAmbienceGain;
      this.crowdLfo = crowdLfo;

      this.initialized = true;
    } catch {
      // AudioContext unavailable or blocked
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(
        muted ? 0 : 0.45,
        this.ctx.currentTime,
        0.04
      );
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public update(params: {
    active: boolean;
    rpmNormalized: number;
    speedKmh: number;
    throttle: boolean;
    braking: boolean;
    onShoulder: boolean;
    airborne: boolean;
    crowdProximity?: number;
  }): void {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (!params.active) {
      this.engineGain?.gain.setTargetAtTime(0, now, 0.08);
      this.noiseGain?.gain.setTargetAtTime(0, now, 0.08);
      this.crowdAmbienceGain?.gain.setTargetAtTime(0, now, 0.14);
      return;
    }

    const rpm = Math.max(0.08, Math.min(1, params.rpmNormalized));
    const baseFreq = 46 + rpm * 128 + (params.throttle ? 10 : 0);
    this.oscPrimary?.frequency.setTargetAtTime(baseFreq, now, 0.05);
    this.oscSub?.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.05);

    const filterCutoff = 240 + rpm * 1150 + (params.throttle ? 260 : 0);
    this.engineFilter?.frequency.setTargetAtTime(filterCutoff, now, 0.06);

    const targetEngineVol = params.throttle ? 0.24 : 0.13;
    this.engineGain?.gain.setTargetAtTime(targetEngineVol, now, 0.06);

    // Road / gravel / wind noise
    const speedNorm = Math.min(1, params.speedKmh / 150);
    let targetNoiseVol = speedNorm * 0.09;
    let targetNoiseFreq = 450 + speedNorm * 900;

    if (params.onShoulder && !params.airborne && params.speedKmh > 8) {
      targetNoiseVol = 0.08 + speedNorm * 0.16;
      targetNoiseFreq = 320 + speedNorm * 420;
    } else if (params.braking && !params.airborne && params.speedKmh > 22) {
      targetNoiseVol = 0.14;
      targetNoiseFreq = 1600;
    } else if (params.airborne) {
      targetNoiseVol = speedNorm * 0.14;
      targetNoiseFreq = 950;
    }

    this.noiseFilter?.frequency.setTargetAtTime(targetNoiseFreq, now, 0.06);
    this.noiseGain?.gain.setTargetAtTime(targetNoiseVol, now, 0.06);

    const prox = Math.max(0, Math.min(1, params.crowdProximity ?? 0));
    const targetCrowdVol = prox > 0.05 ? prox * 0.16 : 0;
    this.crowdAmbienceGain?.gain.setTargetAtTime(targetCrowdVol, now, 0.16);
  }

  public triggerJump(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.18);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  public triggerLand(intensity = 0.6): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + 0.16);
    const vol = Math.min(0.45, 0.18 + intensity * 0.28);
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public triggerLap(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.16, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  public triggerCrash(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;

    // Low impact boom
    const osc = this.ctx.createOscillator();
    const oscGain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(125, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    oscGain.gain.setValueAtTime(0.5, now);
    oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(oscGain);
    oscGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.46);

    // Metallic/gravel crunch burst
    if (this.noiseBuffer) {
      const burst = this.ctx.createBufferSource();
      burst.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2200, now);
      filter.frequency.exponentialRampToValueAtTime(260, now + 0.5);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.45, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
      burst.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.masterGain);
      burst.start(now);
      burst.stop(now + 0.54);
    }
  }

  public triggerStartRev(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.28);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.65);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(950, now);

    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.14);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.7);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.72);
  }

  public triggerThunder(): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.masterGain ||
      !this.noiseBuffer ||
      this.muted
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    filter.frequency.exponentialRampToValueAtTime(55, now + 1.8);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.28, now + 0.15);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.9);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    src.stop(now + 1.95);
  }

  public triggerCrowdCheer(intensity = 0.8): void {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.masterGain ||
      !this.noiseBuffer ||
      this.muted
    ) {
      return;
    }
    const now = this.ctx.currentTime;
    const duration = 2.05;

    // Layer 1 & 2: Dual vocal formant crowd roar ("OOOOOH / YEAAAH!")
    const formants = [
      { start: 540, peak: 880, end: 520, q: 2.1, gainMul: 1.0 },
      { start: 1120, peak: 1680, end: 980, q: 2.4, gainMul: 0.72 },
    ];
    for (const f of formants) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const band = this.ctx.createBiquadFilter();
      band.type = 'bandpass';
      band.frequency.setValueAtTime(f.start, now);
      band.frequency.linearRampToValueAtTime(f.peak, now + 0.42);
      band.frequency.exponentialRampToValueAtTime(f.end, now + duration);
      band.Q.value = f.q;

      const gain = this.ctx.createGain();
      const peak = Math.min(0.32, (0.14 + intensity * 0.18) * f.gainMul);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.24);
      gain.gain.setValueAtTime(peak * 0.88, now + 0.95);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      src.connect(band);
      band.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + duration + 0.05);
    }

    // Layer 3: Crowd applause & clapping bursts
    for (let c = 0; c < 6; c++) {
      const t = now + 0.08 + c * 0.18;
      const clap = this.ctx.createBufferSource();
      clap.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.setValueAtTime(2150 + (c % 2) * 350, t);
      hp.Q.value = 1.4;
      const cGain = this.ctx.createGain();
      cGain.gain.setValueAtTime(0.001, t);
      cGain.gain.linearRampToValueAtTime(0.09 * intensity, t + 0.02);
      cGain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
      clap.connect(hp);
      hp.connect(cGain);
      cGain.connect(this.masterGain);
      clap.start(t);
      clap.stop(t + 0.16);
    }

    // Layer 4: Stadium fan airhorn accent
    const horn = this.ctx.createOscillator();
    const hornGain = this.ctx.createGain();
    horn.type = 'sawtooth';
    const hFilter = this.ctx.createBiquadFilter();
    hFilter.type = 'lowpass';
    hFilter.frequency.value = 950;
    horn.frequency.setValueAtTime(360, now + 0.06);
    horn.frequency.exponentialRampToValueAtTime(495, now + 0.35);
    hornGain.gain.setValueAtTime(0.001, now + 0.06);
    hornGain.gain.linearRampToValueAtTime(0.055 * intensity, now + 0.16);
    hornGain.gain.exponentialRampToValueAtTime(0.001, now + 0.52);
    horn.connect(hFilter);
    hFilter.connect(hornGain);
    hornGain.connect(this.masterGain);
    horn.start(now + 0.06);
    horn.stop(now + 0.56);
  }

  public triggerVictoryFanfare(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.2, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.48);
    });
    this.triggerCrowdCheer(1.0);
  }

  public triggerCoinBonus(): void {
    if (!this.initialized || !this.ctx || !this.masterGain || this.muted) {
      return;
    }
    const now = this.ctx.currentTime;
    const freqs = [987.77, 1318.51];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      const t = now + idx * 0.055;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.11, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
      osc.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public dispose(): void {
    try {
      this.oscPrimary?.stop();
      this.oscSub?.stop();
      this.noiseSource?.stop();
      this.crowdSource?.stop();
      this.crowdLfo?.stop();
      void this.ctx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.ctx = null;
    this.initialized = false;
  }
}
