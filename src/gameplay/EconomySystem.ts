import { BigNumber } from '@core/BigNumber';
import type { EventBus } from '@core/EventBus';
import { GameStateStore, Selectors } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import type { ECSManager } from '@ecs/world';
import { spawnLayerOres } from './OreSpawner';
import { clearAllOreClaims } from '@ai/ClaimSystem';
import type { WorldEventsSystem } from './WorldEventsSystem';

export class EconomySystem {
  private readonly eventBus: EventBus;
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;
  private readonly ecs: ECSManager;
  private readonly unsubs: Array<() => void> = [];
  private worldEvents?: WorldEventsSystem;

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

    this.unsubs.push(
      this.eventBus.on('command:buyUpgrade', ({ upgradeId }) => this.buyUpgrade(upgradeId)),
      this.eventBus.on('command:buyHelper', ({ helperId }) => this.buyHelper(helperId)),
      this.eventBus.on('command:craftPickaxe', ({ pickaxeId }) => this.craftPickaxe(pickaxeId)),
      this.eventBus.on('command:changeLayer', ({ layerId }) => this.changeLayer(layerId)),
    );
  }

  setWorldEvents(worldEvents: WorldEventsSystem): void {
    this.worldEvents = worldEvents;
  }

  getClickDamage(): number {
    const state = this.store.getState();
    const pickaxe = this.data.getPickaxe(state.equippedPickaxeId);
    const sharpLevel = state.upgradeLevels['upg_sharpened_edge'] ?? 0;
    const sharpDef = this.data.getUpgrade('upg_sharpened_edge');
    const mult =
      sharpDef.effect.type === 'clickDamageMult'
        ? 1 + sharpLevel * sharpDef.effect.valuePerLevel
        : 1;
    const prestigeMult = Selectors.prestigeMultiplier(state).toNumber();
    const frenzyMult = this.worldEvents && this.worldEvents.getFrenzyRemaining() > 0 ? 2 : 1;
    return pickaxe.damage * mult * prestigeMult * frenzyMult;
  }

  getAutoRateMultiplier(): number {
    const state = this.store.getState();
    const level = state.upgradeLevels['upg_helper_overclock'] ?? 0;
    const def = this.data.getUpgrade('upg_helper_overclock');
    let mult =
      def.effect.type === 'autoRateMult' ? 1 + level * def.effect.valuePerLevel : 1;
    mult *= Selectors.prestigeMultiplier(state).toNumber();
    if (this.worldEvents) {
      if (this.worldEvents.getOverdriveRemaining() > 0) mult *= 2.0;
      if (this.worldEvents.getJammedRemaining() > 0) mult *= 0.5;
      if (this.worldEvents.getActiveGolem() !== null) mult *= 0.5;
    }
    return mult;
  }

  getTotalHelperDPS(): number {
    const state = this.store.getState();
    const rateMult = this.getAutoRateMultiplier();
    let total = 0;
    for (const def of this.data.getAllHelpers()) {
      const count = state.helperCounts[def.id] ?? 0;
      total += count * def.baseDamage * def.attackRate * rateMult;
    }
    return total;
  }

  getCritChance(): number {
    const state = this.store.getState();
    const pickaxe = this.data.getPickaxe(state.equippedPickaxeId);
    const luckyLevel = state.upgradeLevels['upg_lucky_strike'] ?? 0;
    const luckyDef = this.data.getUpgrade('upg_lucky_strike');
    const bonus =
      luckyDef.effect.type === 'critChanceAdd'
        ? luckyLevel * luckyDef.effect.valuePerLevel
        : 0;
    const baseCrit = Math.min(0.85, pickaxe.critChance + bonus);
    const frenzyMult = this.worldEvents && this.worldEvents.getFrenzyRemaining() > 0 ? 2 : 1;
    return Math.min(0.95, baseCrit * frenzyMult);
  }

  getCritMultiplier(): number {
    const state = this.store.getState();
    return this.data.getPickaxe(state.equippedPickaxeId).critMultiplier;
  }

  getOreValue(oreId: string): BigNumber {
    const state = this.store.getState();
    const oreDef = this.data.getOre(oreId);
    const refineLevel = state.upgradeLevels['upg_ore_refining'] ?? 0;
    const refineDef = this.data.getUpgrade('upg_ore_refining');
    const mult =
      refineDef.effect.type === 'oreValueMult'
        ? 1 + refineLevel * refineDef.effect.valuePerLevel
        : 1;
    const prestigeMult = Selectors.prestigeMultiplier(state);
    return BigNumber.from(oreDef.baseValue).mul(mult).mul(prestigeMult).floor().max(1);
  }

  awardHelperOre(oreId: string, amount: number): BigNumber {
    const earnedCurrency = this.getOreValue(oreId).mul(amount);
    this.store.update(`helperMine:${oreId}`, (s) => {
      const totalStored = Object.values(s.inventory.ores).reduce((a, b) => a + b, 0);
      const canStore = totalStored + amount <= s.inventory.capacity;
      const nextOres = canStore
        ? { ...s.inventory.ores, [oreId]: (s.inventory.ores[oreId] ?? 0) + amount }
        : s.inventory.ores;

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
    return earnedCurrency;
  }

  getHelperCost(helperId: string): BigNumber {
    const def = this.data.getHelper(helperId);
    const count = this.store.getState().helperCounts[helperId] ?? 0;
    return BigNumber.from(def.baseCost).mul(Math.pow(def.costGrowth, count)).floor();
  }

  canAffordHelper(helperId: string): boolean {
    const state = this.store.getState();
    const def = this.data.getHelper(helperId);
    const pickaxe = this.data.getPickaxe(state.equippedPickaxeId);
    if (pickaxe.tier < def.requiredTier) return false;
    return Selectors.currency(state).gte(this.getHelperCost(helperId));
  }

  buyHelper(helperId: string): boolean {
    if (!this.canAffordHelper(helperId)) return false;

    const cost = this.getHelperCost(helperId);
    let newCount = 0;

    this.store.update(`buyHelper:${helperId}`, (s) => {
      newCount = (s.helperCounts[helperId] ?? 0) + 1;
      return {
        ...s,
        currency: Selectors.currency(s).sub(cost).max(0).toJSON(),
        helperCounts: {
          ...s.helperCounts,
          [helperId]: newCount,
        },
      };
    });

    this.eventBus.emit('helper:purchased', {
      helperId,
      newCount,
      cost: cost.toJSON(),
    });
    return true;
  }

  getUpgradeCost(upgradeId: string): BigNumber {
    const def = this.data.getUpgrade(upgradeId);
    const level = this.store.getState().upgradeLevels[upgradeId] ?? 0;
    return BigNumber.from(def.baseCost).mul(Math.pow(def.costGrowth, level)).floor();
  }

  canAffordUpgrade(upgradeId: string): boolean {
    const state = this.store.getState();
    const def = this.data.getUpgrade(upgradeId);
    const level = state.upgradeLevels[upgradeId] ?? 0;
    if (level >= def.maxLevel) return false;
    const pickaxe = this.data.getPickaxe(state.equippedPickaxeId);
    if (pickaxe.tier < def.requiredTier) return false;
    return Selectors.currency(state).gte(this.getUpgradeCost(upgradeId));
  }

  buyUpgrade(upgradeId: string): boolean {
    if (!this.canAffordUpgrade(upgradeId)) return false;

    const def = this.data.getUpgrade(upgradeId);
    const cost = this.getUpgradeCost(upgradeId);
    let newLevel = 0;

    this.store.update(`buyUpgrade:${upgradeId}`, (s) => {
      newLevel = (s.upgradeLevels[upgradeId] ?? 0) + 1;
      const nextCurrency = Selectors.currency(s).sub(cost).max(0).toJSON();
      const nextCapacity =
        def.effect.type === 'inventoryCapacityAdd'
          ? s.inventory.capacity + def.effect.valuePerLevel
          : s.inventory.capacity;

      return {
        ...s,
        currency: nextCurrency,
        upgradeLevels: {
          ...s.upgradeLevels,
          [upgradeId]: newLevel,
        },
        inventory: {
          ...s.inventory,
          capacity: nextCapacity,
        },
      };
    });

    this.eventBus.emit('upgrade:purchased', {
      upgradeId,
      newLevel,
      cost: cost.toJSON(),
    });
    return true;
  }

  canCraftPickaxe(pickaxeId: string): boolean {
    const state = this.store.getState();
    if (state.unlockedPickaxeIds.includes(pickaxeId)) return false;
    const def = this.data.getPickaxe(pickaxeId);
    if (Selectors.currency(state).lt(def.costCurrency)) return false;

    for (const [oreId, required] of Object.entries(def.costOres)) {
      if ((state.inventory.ores[oreId] ?? 0) < required) return false;
    }
    return true;
  }

  craftPickaxe(pickaxeId: string): boolean {
    const state = this.store.getState();
    if (state.unlockedPickaxeIds.includes(pickaxeId)) {
      this.store.update(`equipPickaxe:${pickaxeId}`, (s) => ({
        ...s,
        equippedPickaxeId: pickaxeId,
      }));
      return true;
    }

    if (!this.canCraftPickaxe(pickaxeId)) return false;
    const def = this.data.getPickaxe(pickaxeId);

    this.store.update(`craftPickaxe:${pickaxeId}`, (s) => {
      const nextCurrency = Selectors.currency(s).sub(def.costCurrency).max(0).toJSON();
      const nextOres = { ...s.inventory.ores };
      for (const [oreId, required] of Object.entries(def.costOres)) {
        nextOres[oreId] = Math.max(0, (nextOres[oreId] ?? 0) - required);
      }

      const nextLayers =
        def.unlocksLayerId && !s.unlockedLayerIds.includes(def.unlocksLayerId)
          ? [...s.unlockedLayerIds, def.unlocksLayerId]
          : s.unlockedLayerIds;

      return {
        ...s,
        currency: nextCurrency,
        equippedPickaxeId: pickaxeId,
        unlockedPickaxeIds: [...s.unlockedPickaxeIds, pickaxeId],
        unlockedLayerIds: nextLayers,
        inventory: {
          ...s.inventory,
          ores: nextOres,
        },
      };
    });

    this.eventBus.emit('tier:unlocked', {
      tier: def.tier,
      pickaxeId: def.id,
      oreId: def.unlocksOreId,
    });

    return true;
  }

  changeLayer(layerId: string): boolean {
    const state = this.store.getState();
    if (!state.unlockedLayerIds.includes(layerId)) return false;
    if (state.currentLayerId === layerId) return false;

    const layer = this.data.getLayer(layerId);
    this.store.update(`changeLayer:${layerId}`, (s) => ({
      ...s,
      currentLayerId: layerId,
    }));

    clearAllOreClaims(this.ecs.world);
    spawnLayerOres(this.ecs.world, this.data, layerId);

    this.eventBus.emit('layer:entered', {
      layerId,
      depthIndex: layer.depthIndex,
    });
    return true;
  }

  sellAllOres(): BigNumber {
    const state = this.store.getState();
    let total = BigNumber.ZERO;

    for (const [oreId, count] of Object.entries(state.inventory.ores)) {
      if (count > 0) {
        total = total.add(this.getOreValue(oreId).mul(count));
      }
    }

    if (total.lte(0)) return BigNumber.ZERO;

    this.store.update('sellAllOres', (s) => ({
      ...s,
      currency: Selectors.currency(s).add(total).toJSON(),
      inventory: {
        ...s.inventory,
        ores: {},
      },
      stats: {
        ...s.stats,
        totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned).add(total).toJSON(),
      },
    }));

    return total;
  }

  dispose(): void {
    for (const unsub of this.unsubs) unsub();
    this.unsubs.length = 0;
  }
}
