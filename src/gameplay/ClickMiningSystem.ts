import { hasComponent } from 'bitecs';
import { BigNumber } from '@core/BigNumber';
import type { EventBus } from '@core/EventBus';
import { GameStateStore, Selectors } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import type { ECSManager } from '@ecs/world';
import { Health, MineableOre } from '@ecs/components';
import type { EconomySystem } from './EconomySystem';

export class ClickMiningSystem {
  private readonly eventBus: EventBus;
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;
  private readonly ecs: ECSManager;
  private readonly economy: EconomySystem;
  private readonly unsub: () => void;

  constructor(
    eventBus: EventBus,
    store: GameStateStore,
    data: GameDataRegistry,
    ecs: ECSManager,
    economy: EconomySystem,
  ) {
    this.eventBus = eventBus;
    this.store = store;
    this.data = data;
    this.ecs = ecs;
    this.economy = economy;

    this.unsub = this.eventBus.on('command:mine', ({ entityId }) => {
      this.handleMineCommand(entityId);
    });
  }

  private handleMineCommand(entityId: number): void {
    const world = this.ecs.world;
    if (!hasComponent(world, MineableOre, entityId) || !hasComponent(world, Health, entityId)) {
      return;
    }
    if (MineableOre.depleted[entityId] === 1) {
      return;
    }

    const state = this.store.getState();
    const pickaxe = this.data.getPickaxe(state.equippedPickaxeId);
    const oreDef = this.data.getOreByIndex(MineableOre.oreTypeIndex[entityId]);

    // If pickaxe tier is lower than ore tier, deal reduced chip damage
    const tierPenalty = pickaxe.tier < oreDef.tier ? 0.15 : 1.0;

    const isCrit = Math.random() < this.economy.getCritChance();
    const baseDamage = this.economy.getClickDamage() * tierPenalty;
    const finalDamage = Math.max(1, Math.round(isCrit ? baseDamage * this.economy.getCritMultiplier() : baseDamage));

    const nextHealth = Math.max(0, Health.current[entityId] - finalDamage);
    Health.current[entityId] = nextHealth;

    this.store.update('click', (s) => ({
      ...s,
      stats: {
        ...s.stats,
        totalClicks: s.stats.totalClicks + 1,
      },
    }));

    this.eventBus.emit('ore:damaged', {
      entityId,
      oreId: oreDef.id,
      damage: String(finalDamage),
      remainingHealth: String(nextHealth),
      maxHealth: String(Health.max[entityId]),
      isCrit,
    });

    if (nextHealth <= 0) {
      MineableOre.depleted[entityId] = 1;
      MineableOre.respawnTimer[entityId] = MineableOre.respawnDuration[entityId];

      const value = this.economy.getOreValue(oreDef.id);
      const amount = isCrit ? 2 : 1;
      const earnedCurrency = value.mul(amount);

      this.store.update(`mine:${oreDef.id}`, (s) => {
        const totalStored = Object.values(s.inventory.ores).reduce((a, b) => a + b, 0);
        const canStore = totalStored + amount <= s.inventory.capacity;
        const nextOres = canStore
          ? { ...s.inventory.ores, [oreDef.id]: (s.inventory.ores[oreDef.id] ?? 0) + amount }
          : s.inventory.ores;

        // Instant payout + bank ore for crafting (or full value if satchel is full)
        return {
          ...s,
          currency: Selectors.currency(s).add(earnedCurrency).toJSON(),
          inventory: {
            ...s.inventory,
            ores: nextOres,
          },
          stats: {
            ...s.stats,
            totalOresMined: s.stats.totalOresMined + amount,
            totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned)
              .add(earnedCurrency)
              .toJSON(),
          },
        };
      });

      this.eventBus.emit('ore:mined', {
        entityId,
        oreId: oreDef.id,
        amount,
        value: earnedCurrency.toJSON(),
        isCrit,
        source: 'player',
      });
    }
  }

  dispose(): void {
    this.unsub();
  }
}
