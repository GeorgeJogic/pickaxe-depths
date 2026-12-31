import { BigNumber } from '@core/BigNumber';
import type { EventBus } from '@core/EventBus';
import { createInitialGameState, GameStateStore, Selectors } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import type { ECSManager } from '@ecs/world';
import { defineQuery, removeEntity } from 'bitecs';
import { Miner } from '@ecs/components';
import { spawnLayerOres } from './OreSpawner';
import { clearAllOreClaims } from '@ai/ClaimSystem';

const helperQuery = defineQuery([Miner]);

export class PrestigeSystem {
  private readonly eventBus: EventBus;
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;
  private readonly ecs: ECSManager;
  private readonly unsub: () => void;

  // Minimum lifetime gold required to earn the first Prestige Shard
  private readonly threshold = new BigNumber(5000);

  constructor(
    eventBus: EventBus,
    store: GameStateStore,
    data: GameDataRegistry,
    ecs: ECSManager,
  ) {
    this.eventBus = eventBus;
    this.store = store;
    this.data = data;
    this.ecs = ecs;

    this.unsub = this.eventBus.on('command:prestige', () => {
      this.executePrestige();
    });
  }

  getPendingShards(): BigNumber {
    const state = this.store.getState();
    const earned = BigNumber.from(state.stats.totalCurrencyEarned);
    if (earned.lt(this.threshold)) return BigNumber.ZERO;
    // Cube-root scaling for smooth incremental prestige progression
    const ratio = earned.div(this.threshold).toNumber();
    const shards = Math.floor(Math.pow(ratio, 0.45));
    return new BigNumber(Math.max(0, shards));
  }

  canPrestige(): boolean {
    return this.getPendingShards().gt(0);
  }

  executePrestige(): boolean {
    const pending = this.getPendingShards();
    if (pending.lte(0)) return false;

    const current = this.store.getState();
    const totalShards = Selectors.prestigeShards(current).add(pending);
    // Each shard grants +25% permanent multiplier
    const nextMultiplier = BigNumber.ONE.add(totalShards.mul(0.25));
    const nextCount = current.prestigeCount + 1;

    // Clear active helper entities from ECS
    const helpers = helperQuery(this.ecs.world);
    for (let i = 0; i < helpers.length; i++) {
      removeEntity(this.ecs.world, helpers[i]);
    }

    const fresh = createInitialGameState();
    this.store.replaceState(
      {
        ...fresh,
        prestigeShards: totalShards.toJSON(),
        prestigeCount: nextCount,
        prestigeMultiplier: nextMultiplier.toJSON(),
        claimedQuestIds: current.claimedQuestIds,
        stats: {
          ...fresh.stats,
          playTimeSeconds: current.stats.playTimeSeconds,
        },
      },
      'prestige',
    );

    clearAllOreClaims(this.ecs.world);
    spawnLayerOres(this.ecs.world, this.data, fresh.currentLayerId);

    this.eventBus.emit('prestige:started', {
      prestigeCount: nextCount,
      shardsEarned: pending.toJSON(),
      newMultiplier: nextMultiplier.toJSON(),
    });

    return true;
  }

  dispose(): void {
    this.unsub();
  }
}
