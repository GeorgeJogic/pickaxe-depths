export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private ambientGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private brownNoiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private unlocked = false;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.compressor = this.ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -10;
    this.compressor.knee.value = 12;
    this.compressor.ratio.value = 8;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.12;
    this.compressor.connect(this.ctx.destination);

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.45;
    this.masterGain.connect(this.compressor);

    this.createNoiseBuffers(this.ctx);

    // Subtle deep cave ambient rumble
    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.06;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 110;

    this.ambientOsc = this.ctx.createOscillator();
    this.ambientOsc.type = 'sawtooth';
    this.ambientOsc.frequency.value = 46;
    this.ambientOsc.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    this.ambientOsc.start();

    this.unlocked = true;
  }

  private createNoiseBuffers(ctx: AudioContext): void {
    const length = Math.floor(ctx.sampleRate * 1.5);

    const white = ctx.createBuffer(1, length, ctx.sampleRate);
    const whiteData = white.getChannelData(0);
    for (let i = 0; i < length; i++) {
      whiteData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuffer = white;

    const brown = ctx.createBuffer(1, length, ctx.sampleRate);
    const brownData = brown.getChannelData(0);
    let last = 0;
    let maxAmp = 0.001;
    for (let i = 0; i < length; i++) {
      const w = Math.random() * 2 - 1;
      last = (last + 0.045 * w) / 1.045;
      brownData[i] = last;
      const abs = Math.abs(last);
      if (abs > maxAmp) maxAmp = abs;
    }
    const norm = 0.85 / maxAmp;
    for (let i = 0; i < length; i++) {
      brownData[i] *= norm;
    }
    this.brownNoiseBuffer = brown;
  }

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.45, this.ctx.currentTime, 0.03);
    }
    return this.muted;
  }

  setLayerDepth(depthIndex: number): void {
    if (!this.ctx || !this.ambientOsc) return;
    const targetFreq = Math.max(32, 48 - depthIndex * 2.5);
    this.ambientOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.35);
  }

  updateListener(
    pos: { x: number; y: number; z: number },
    forward: { x: number; y: number; z: number },
  ): void {
    if (!this.ctx) return;
    const listener = this.ctx.listener;
    if (listener.positionX) {
      const t = this.ctx.currentTime;
      listener.positionX.setTargetAtTime(pos.x, t, 0.02);
      listener.positionY.setTargetAtTime(pos.y, t, 0.02);
      listener.positionZ.setTargetAtTime(pos.z, t, 0.02);
      listener.forwardX.setTargetAtTime(forward.x, t, 0.02);
      listener.forwardY.setTargetAtTime(forward.y, t, 0.02);
      listener.forwardZ.setTargetAtTime(forward.z, t, 0.02);
      listener.upX.setTargetAtTime(0, t, 0.02);
      listener.upY.setTargetAtTime(1, t, 0.02);
      listener.upZ.setTargetAtTime(0, t, 0.02);
    } else if (typeof listener.setPosition === 'function') {
      listener.setPosition(pos.x, pos.y, pos.z);
      if (typeof listener.setOrientation === 'function') {
        listener.setOrientation(forward.x, forward.y, forward.z, 0, 1, 0);
      }
    }
  }

  playOreHit(cue: string, isCrit: boolean, worldPos?: { x: number; y: number; z: number }): void {
    if (!this.isReady()) return;
    const ctx = this.ctx!;
    const now = ctx.currentTime;
    const critScale = isCrit ? 1.38 : 1.0;

    if (cue === 'hit_metal') {
      this.playRockLayers(now, isCrit, worldPos, 0.65);
      this.playDampedRing(now, 680 * this.rand(0.94, 1.06), 0.09, 0.14 * critScale, worldPos);
      this.playDampedRing(now, 1140 * this.rand(0.94, 1.06), 0.07, 0.08 * critScale, worldPos);
    } else if (cue === 'hit_crystal') {
      this.playRockLayers(now, isCrit, worldPos, 0.72);
      this.playDampedRing(now, 1320 * this.rand(0.95, 1.05), 0.11, 0.11 * critScale, worldPos);
      this.playDampedRing(now, 1980 * this.rand(0.95, 1.05), 0.08, 0.06 * critScale, worldPos);
    } else if (cue === 'hit_obsidian') {
      // Sharp glassy snap + dense low volcanic rock crunch
      this.playNoiseSlice(
        this.whiteNoiseBuffer,
        now,
        0.024,
        'highpass',
        this.rand(2900, 4200),
        1.1,
        0.28 * critScale,
        worldPos,
      );
      this.playNoiseSlice(
        this.brownNoiseBuffer,
        now,
        0.085,
        'lowpass',
        this.rand(130, 200),
        0.9,
        0.38 * critScale,
        worldPos,
      );
      this.playPebbleChips(now, isCrit ? 4 : 2, 1.0, worldPos);
    } else {
      // hit_stone: pure dry rock crack + fracture crunch + thud + pebble chips
      this.playRockLayers(now, isCrit, worldPos, 1.0);
    }

    if (isCrit) {
      // Brief subtle metallic pickaxe tip tink underneath the heavy stone split
      this.playDampedRing(now, this.rand(2600, 3100), 0.038, 0.07, worldPos);
    }
  }

  playOreBreak(
    worldPos?: { x: number; y: number; z: number },
    cue = 'hit_stone',
    isHelper = false,
  ): void {
    if (!this.isReady()) return;
    const now = this.ctx!.currentTime;
    const mix = isHelper ? 0.36 : 1.0;

    // Main rock split: heavy low-mid crunch + sharp initial crack
    this.playNoiseSlice(
      this.brownNoiseBuffer,
      now,
      this.rand(0.16, 0.24),
      'lowpass',
      isHelper ? this.rand(180, 260) : this.rand(220, 340),
      0.8,
      0.44 * mix,
      worldPos,
    );
    this.playNoiseSlice(
      this.whiteNoiseBuffer,
      now,
      0.095,
      'bandpass',
      isHelper ? this.rand(800, 1200) : this.rand(1200, 2100),
      1.6,
      0.3 * mix,
      worldPos,
    );

    // Tumbling rubble tail: 5-8 staggered micro-crunches & pebble clicks over 90-460 ms
    const rubbleCount = isHelper ? 4 : 6 + Math.floor(Math.random() * 3);
    for (let i = 0; i < rubbleCount; i++) {
      const progress = i / Math.max(1, rubbleCount - 1);
      const delay = 0.09 + progress * 0.34 + this.rand(-0.015, 0.025);
      const freq = isHelper
        ? this.rand(650, 1200) * (1 - progress * 0.35)
        : this.rand(1100, 2600) * (1 - progress * 0.45);
      const vol = (0.14 - progress * 0.09) * mix * this.rand(0.85, 1.15);
      const buf = i % 2 === 0 ? this.whiteNoiseBuffer : this.brownNoiseBuffer;
      this.playNoiseSlice(
        buf,
        now + delay,
        this.rand(0.018, 0.042),
        'bandpass',
        Math.max(280, freq),
        this.rand(1.6, 2.5),
        Math.max(0.015, vol),
        worldPos,
      );
    }

    // Subtle soft reward chime only for non-stone player breaks
    if (!isHelper && cue !== 'hit_stone') {
      this.playDampedRing(now + 0.03, 880, 0.12, 0.055, worldPos);
    }
  }

  playUpgrade(): void {
    this.playTone(440, 660, 0.11, 'triangle', 0.2);
    window.setTimeout(() => this.playTone(660, 880, 0.14, 'sine', 0.18), 70);
  }

  playTierUnlock(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      window.setTimeout(() => this.playTone(freq, freq * 1.02, 0.22, 'triangle', 0.22), i * 85);
    });
  }

  playLayerTransition(): void {
    this.playTone(130, 58, 0.45, 'sawtooth', 0.22);
  }

  playChestFanfare(): void {
    this.playTone(523, 659, 0.14, 'triangle', 0.24);
    window.setTimeout(() => this.playTone(659, 784, 0.14, 'triangle', 0.24), 90);
    window.setTimeout(() => this.playTone(784, 1046, 0.26, 'sine', 0.26), 180);
  }

  playLeverPull(): void {
    this.playTone(180, 95, 0.12, 'square', 0.24);
    window.setTimeout(() => this.playTone(320, 880, 0.28, 'sawtooth', 0.18), 80);
  }

  playBoulderShatter(): void {
    if (!this.isReady()) return;
    this.playOreBreak(undefined, 'hit_stone', false);
  }

  playGolemHit(isDefeat: boolean, worldPos?: { x: number; y: number; z: number }): void {
    if (!this.isReady()) return;
    const now = this.ctx!.currentTime;
    const scale = isDefeat ? 1.45 : 1.1;

    // Heavy boulder thud + gritty mid crunch
    this.playNoiseSlice(
      this.brownNoiseBuffer,
      now,
      isDefeat ? 0.28 : 0.11,
      'lowpass',
      this.rand(95, 145),
      0.8,
      0.46 * scale,
      worldPos,
    );
    this.playNoiseSlice(
      this.whiteNoiseBuffer,
      now,
      isDefeat ? 0.16 : 0.08,
      'bandpass',
      this.rand(420, 750),
      1.9,
      0.32 * scale,
      worldPos,
    );
    this.playPebbleChips(now, isDefeat ? 6 : 3, scale, worldPos);
  }

  private isReady(): boolean {
    if (!this.unlocked || !this.ctx || !this.masterGain || this.muted) return false;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return true;
  }

  private playRockLayers(
    now: number,
    isCrit: boolean,
    worldPos: { x: number; y: number; z: number } | undefined,
    scale: number,
  ): void {
    const critMult = isCrit ? 1.35 : 1.0;
    const level = scale * critMult;

    // Layer A: Sharp Contact Crack (0-22 ms)
    this.playNoiseSlice(
      this.whiteNoiseBuffer,
      now,
      this.rand(0.014, 0.022),
      'bandpass',
      this.rand(2000, 4200),
      1.2,
      0.26 * level,
      worldPos,
    );

    // Layer B: Gritty Stone Fracture (0-95 ms)
    this.playNoiseSlice(
      this.whiteNoiseBuffer,
      now,
      isCrit ? this.rand(0.085, 0.115) : this.rand(0.065, 0.095),
      'bandpass',
      this.rand(550, 1300),
      this.rand(1.8, 2.8),
      0.32 * level,
      worldPos,
    );

    // Layer C: Solid Rock Thud (0-65 ms, no pitch sweep)
    this.playNoiseSlice(
      this.brownNoiseBuffer,
      now,
      isCrit ? 0.085 : 0.065,
      'lowpass',
      this.rand(110, 190),
      0.7,
      0.38 * level,
      worldPos,
    );

    // Layer D: Loose Pebble Chips (2-4 tiny clicks)
    const chipCount = isCrit ? 4 : 2 + Math.floor(Math.random() * 2);
    this.playPebbleChips(now, chipCount, level, worldPos);
  }

  private playPebbleChips(
    now: number,
    count: number,
    level: number,
    worldPos?: { x: number; y: number; z: number },
  ): void {
    for (let i = 0; i < count; i++) {
      const delay = 0.035 + i * 0.032 + this.rand(0, 0.025);
      this.playNoiseSlice(
        this.whiteNoiseBuffer,
        now + delay,
        this.rand(0.01, 0.028),
        'bandpass',
        this.rand(1400, 3800),
        2.1,
        this.rand(0.05, 0.11) * level,
        worldPos,
      );
    }
  }

  private playNoiseSlice(
    buffer: AudioBuffer | null,
    startTime: number,
    duration: number,
    filterType: BiquadFilterType,
    freq: number,
    q: number,
    volume: number,
    worldPos?: { x: number; y: number; z: number },
  ): void {
    if (!this.ctx || !buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.playbackRate.value = this.rand(0.88, 1.14);

    const filter = this.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = freq;
    filter.Q.value = q;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, startTime);
    gain.gain.linearRampToValueAtTime(volume, startTime + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);

    src.connect(filter);
    filter.connect(gain);
    this.connectWithOptionalSpatial(gain, worldPos);

    const maxOffset = Math.max(0.02, buffer.duration - duration - 0.05);
    const offset = Math.random() * maxOffset;
    src.start(startTime, offset, duration + 0.02);
  }

  private playDampedRing(
    startTime: number,
    freq: number,
    duration: number,
    volume: number,
    worldPos?: { x: number; y: number; z: number },
  ): void {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, startTime);
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.0008, startTime + duration);
    osc.connect(gain);
    this.connectWithOptionalSpatial(gain, worldPos);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.015);
  }

  private rand(min: number, max: number): number {
    return min + Math.random() * (max - min);
  }

  private playTone(
    startFreq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    if (!this.isReady() || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  private connectWithOptionalSpatial(
    source: AudioNode,
    worldPos?: { x: number; y: number; z: number },
  ): void {
    if (!this.ctx || !this.masterGain) return;
    if (!worldPos) {
      source.connect(this.masterGain);
      return;
    }

    const panner = this.ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 2.5;
    panner.maxDistance = 24;
    panner.positionX.value = worldPos.x;
    panner.positionY.value = worldPos.y;
    panner.positionZ.value = worldPos.z;

    source.connect(panner);
    panner.connect(this.masterGain);
  }

  dispose(): void {
    if (this.ambientOsc) {
      try {
        this.ambientOsc.stop();
      } catch {
        // already stopped
      }
      this.ambientOsc.disconnect();
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
