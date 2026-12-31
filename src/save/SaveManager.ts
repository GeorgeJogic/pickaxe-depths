import { BigNumber } from '@core/BigNumber';
import { createInitialGameState, GameStateStore, type GameStateSnapshot, Selectors } from '@core/GameState';
import type { EconomySystem } from '@gameplay/EconomySystem';

const STORAGE_KEY = 'pickaxe_depths_save_v2';

export interface OfflineProgressReport {
  readonly elapsedSeconds: number;
  readonly earnedGold: BigNumber;
}

export class SaveManager {
  private readonly store: GameStateStore;
  private readonly economy: EconomySystem;
  private autosaveTimerId: number | null = null;

  constructor(store: GameStateStore, economy: EconomySystem) {
    this.store = store;
    this.economy = economy;
  }

  startAutosave(intervalSeconds = 15): void {
    this.stopAutosave();
    this.autosaveTimerId = window.setInterval(() => {
      this.save();
    }, intervalSeconds * 1000);
    window.addEventListener('beforeunload', this.handleBeforeUnload);
  }

  stopAutosave(): void {
    if (this.autosaveTimerId !== null) {
      window.clearInterval(this.autosaveTimerId);
      this.autosaveTimerId = null;
    }
    window.removeEventListener('beforeunload', this.handleBeforeUnload);
  }

  save(): void {
    const snapshot: GameStateSnapshot = {
      ...this.store.getState(),
      lastSavedAt: Date.now(),
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore quota errors in private browsing
    }
  }

  loadAndApplyOffline(): OfflineProgressReport | null {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as Partial<GameStateSnapshot>;
      const migrated = this.migrate(parsed);
      this.store.replaceState(migrated, 'load');
      return this.applyOfflineEarnings(migrated.lastSavedAt);
    } catch {
      return null;
    }
  }

  exportSaveString(): string {
    this.save();
    const json = JSON.stringify(this.store.getState());
    return btoa(unescape(encodeURIComponent(json)));
  }

  importSaveString(encoded: string): boolean {
    try {
      const json = decodeURIComponent(escape(atob(encoded.trim())));
      const parsed = JSON.parse(json) as unknown;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return false;
      }
      const migrated = this.migrate(parsed as Partial<GameStateSnapshot>);
      this.store.replaceState(migrated, 'import');
      this.save();
      return true;
    } catch {
      return false;
    }
  }

  resetSave(): void {
    localStorage.removeItem(STORAGE_KEY);
    this.store.replaceState(createInitialGameState(), 'reset');
  }

  private migrate(raw: Partial<GameStateSnapshot>): GameStateSnapshot {
    const base = createInitialGameState();
    return {
      ...base,
      ...raw,
      version: base.version,
      claimedQuestIds: Array.isArray(raw.claimedQuestIds) ? raw.claimedQuestIds : [],
      inventory: {
        ...base.inventory,
        ...(raw.inventory ?? {}),
      },
      stats: {
        ...base.stats,
        ...(raw.stats ?? {}),
      },
    };
  }

  private applyOfflineEarnings(lastSavedAt: number): OfflineProgressReport | null {
    const elapsedSeconds = Math.floor((Date.now() - lastSavedAt) / 1000);
    if (elapsedSeconds < 10) return null;

    const cappedSeconds = Math.min(elapsedSeconds, 60 * 60 * 8); // Up to 8 hours
    const dps = this.economy.getTotalHelperDPS();
    if (dps <= 0) return null;

    const state = this.store.getState();
    const deepShiftLevel = state.upgradeLevels['upg_deep_shift'] ?? 0;
    const efficiency = 0.25 + deepShiftLevel * 0.1;
    const earned = new BigNumber(dps * cappedSeconds * efficiency * 0.35).floor();
    if (earned.lte(0)) return null;

    this.store.update('offlineEarnings', (s) => ({
      ...s,
      currency: Selectors.currency(s).add(earned).toJSON(),
      stats: {
        ...s.stats,
        totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned).add(earned).toJSON(),
      },
      lastSavedAt: Date.now(),
    }));

    return { elapsedSeconds: cappedSeconds, earnedGold: earned };
  }

  private readonly handleBeforeUnload = (): void => {
    this.save();
  };
}
