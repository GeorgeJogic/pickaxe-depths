import { BigNumber } from './BigNumber';
import { EventBus } from './EventBus';

export interface InventoryState {
  readonly ores: Readonly<Record<string, number>>;
  readonly capacity: number;
}

export interface StatsState {
  readonly totalClicks: number;
  readonly totalOresMined: number;
  readonly totalCurrencyEarned: string;
  readonly playTimeSeconds: number;
}

export interface GameStateSnapshot {
  readonly version: number;
  readonly currency: string;
  readonly prestigeShards: string;
  readonly prestigeCount: number;
  readonly prestigeMultiplier: string;
  readonly currentLayerId: string;
  readonly unlockedLayerIds: readonly string[];
  readonly equippedPickaxeId: string;
  readonly unlockedPickaxeIds: readonly string[];
  readonly upgradeLevels: Readonly<Record<string, number>>;
  readonly helperCounts: Readonly<Record<string, number>>;
  readonly claimedQuestIds: readonly string[];
  readonly inventory: InventoryState;
  readonly stats: StatsState;
  readonly lastSavedAt: number;
}

export type StateUpdater = (current: GameStateSnapshot) => GameStateSnapshot;
export type StateSelector<T> = (state: GameStateSnapshot) => T;

export function createInitialGameState(): GameStateSnapshot {
  return Object.freeze({
    version: 2,
    currency: BigNumber.ZERO.toJSON(),
    prestigeShards: BigNumber.ZERO.toJSON(),
    prestigeCount: 0,
    prestigeMultiplier: BigNumber.ONE.toJSON(),
    currentLayerId: 'layer_surface_shaft',
    unlockedLayerIds: Object.freeze(['layer_surface_shaft']),
    equippedPickaxeId: 'pickaxe_wooden',
    unlockedPickaxeIds: Object.freeze(['pickaxe_wooden']),
    upgradeLevels: Object.freeze({}),
    helperCounts: Object.freeze({}),
    claimedQuestIds: Object.freeze([]),
    inventory: Object.freeze({
      ores: Object.freeze({}),
      capacity: 100,
    }),
    stats: Object.freeze({
      totalClicks: 0,
      totalOresMined: 0,
      totalCurrencyEarned: BigNumber.ZERO.toJSON(),
      playTimeSeconds: 0,
    }),
    lastSavedAt: Date.now(),
  });
}

export class GameStateStore {
  private state: GameStateSnapshot;
  private readonly history: GameStateSnapshot[] = [];
  private readonly maxHistory: number;
  private readonly eventBus: EventBus;

  constructor(
    eventBus: EventBus,
    initialState: GameStateSnapshot = createInitialGameState(),
    maxHistory = 20,
  ) {
    this.eventBus = eventBus;
    this.state = initialState;
    this.maxHistory = maxHistory;
  }

  getState(): GameStateSnapshot {
    return this.state;
  }

  select<T>(selector: StateSelector<T>): T {
    return selector(this.state);
  }

  update(reason: string, updater: StateUpdater, recordHistory = false): GameStateSnapshot {
    const nextState = updater(this.state);
    if (nextState === this.state) {
      return this.state;
    }

    if (recordHistory) {
      this.history.push(this.state);
      if (this.history.length > this.maxHistory) {
        this.history.shift();
      }
    }

    this.state = nextState;
    this.eventBus.emit('state:changed', { reason });
    return this.state;
  }

  undo(): boolean {
    const previous = this.history.pop();
    if (!previous) return false;
    this.state = previous;
    this.eventBus.emit('state:changed', { reason: 'undo' });
    return true;
  }

  replaceState(snapshot: GameStateSnapshot, reason = 'load'): void {
    this.history.length = 0;
    this.state = snapshot;
    this.eventBus.emit('state:changed', { reason });
  }
}

export const Selectors = {
  currency: (s: GameStateSnapshot): BigNumber => BigNumber.from(s.currency),
  prestigeShards: (s: GameStateSnapshot): BigNumber => BigNumber.from(s.prestigeShards),
  prestigeMultiplier: (s: GameStateSnapshot): BigNumber => BigNumber.from(s.prestigeMultiplier),
  currentLayerId: (s: GameStateSnapshot): string => s.currentLayerId,
  equippedPickaxeId: (s: GameStateSnapshot): string => s.equippedPickaxeId,
  upgradeLevel:
    (upgradeId: string) =>
    (s: GameStateSnapshot): number =>
      s.upgradeLevels[upgradeId] ?? 0,
  helperCount:
    (helperId: string) =>
    (s: GameStateSnapshot): number =>
      s.helperCounts[helperId] ?? 0,
  oreCount:
    (oreId: string) =>
    (s: GameStateSnapshot): number =>
      s.inventory.ores[oreId] ?? 0,
};
