export type QualityPresetId = 'low' | 'medium' | 'high' | 'ultra';

export interface QualityPreset {
  readonly id: QualityPresetId;
  readonly label: string;
  readonly maxPixelRatio: number;
  readonly shadowsEnabled: boolean;
  readonly bloomEnabled: boolean;
  readonly maxActiveParticles: number;
  readonly oreLodDetail: number;
}

export const QUALITY_PRESETS: Readonly<Record<QualityPresetId, QualityPreset>> = {
  low: {
    id: 'low',
    label: 'Low',
    maxPixelRatio: 1.0,
    shadowsEnabled: false,
    bloomEnabled: false,
    maxActiveParticles: 60,
    oreLodDetail: 0,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    maxPixelRatio: 1.25,
    shadowsEnabled: true,
    bloomEnabled: false,
    maxActiveParticles: 120,
    oreLodDetail: 1,
  },
  high: {
    id: 'high',
    label: 'High',
    maxPixelRatio: 1.75,
    shadowsEnabled: true,
    bloomEnabled: true,
    maxActiveParticles: 200,
    oreLodDetail: 1,
  },
  ultra: {
    id: 'ultra',
    label: 'Ultra',
    maxPixelRatio: 2.0,
    shadowsEnabled: true,
    bloomEnabled: true,
    maxActiveParticles: 240,
    oreLodDetail: 2,
  },
};

const PRESET_ORDER: readonly QualityPresetId[] = ['low', 'medium', 'high', 'ultra'];

export class QualityManager {
  private currentId: QualityPresetId = 'high';
  private autoMode = true;
  private lowFpsTimer = 0;
  private highFpsTimer = 0;
  private readonly listeners = new Set<(preset: QualityPreset) => void>();

  getPreset(): QualityPreset {
    return QUALITY_PRESETS[this.currentId];
  }

  getPresetId(): QualityPresetId {
    return this.currentId;
  }

  isAutoMode(): boolean {
    return this.autoMode;
  }

  setMode(mode: 'auto' | QualityPresetId): void {
    if (mode === 'auto') {
      this.autoMode = true;
      return;
    }
    this.autoMode = false;
    this.applyPreset(mode);
  }

  onChange(listener: (preset: QualityPreset) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  updateAutoQuality(fps: number, dt: number): void {
    if (!this.autoMode || fps <= 0) return;

    const currentIndex = PRESET_ORDER.indexOf(this.currentId);

    if (fps < 42 && currentIndex > 0) {
      this.lowFpsTimer += dt;
      this.highFpsTimer = 0;
      if (this.lowFpsTimer >= 3.0) {
        this.lowFpsTimer = 0;
        this.applyPreset(PRESET_ORDER[currentIndex - 1]);
      }
    } else if (fps >= 57 && currentIndex < PRESET_ORDER.length - 1) {
      this.highFpsTimer += dt;
      this.lowFpsTimer = 0;
      if (this.highFpsTimer >= 6.0) {
        this.highFpsTimer = 0;
        this.applyPreset(PRESET_ORDER[currentIndex + 1]);
      }
    } else {
      this.lowFpsTimer = 0;
      this.highFpsTimer = 0;
    }
  }

  private applyPreset(id: QualityPresetId): void {
    if (id === this.currentId) return;
    this.currentId = id;
    const preset = QUALITY_PRESETS[id];
    for (const listener of this.listeners) {
      listener(preset);
    }
  }
}
