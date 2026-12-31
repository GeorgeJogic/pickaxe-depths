import { describe, expect, it } from 'vitest';
import { Container } from '@core/Container';
import { EventBus } from '@core/EventBus';
import { GameStateStore, Selectors, createInitialGameState } from '@core/GameState';
import { GameDataRegistry } from '@data/DataLoader';
import { ECSManager } from '@ecs/world';
import { EconomySystem } from '@gameplay/EconomySystem';
import { PrestigeSystem } from '@gameplay/PrestigeSystem';

function setupEconomy() {
  const eventBus = new EventBus();
  const data = new GameDataRegistry();
  data.loadDefaults();
  const store = new GameStateStore(eventBus, createInitialGameState(), 5);
  const ecs = new ECSManager();
  const container = new Container();
  const economy = new EconomySystem(eventBus, store, data, ecs);
  const prestige = new PrestigeSystem(eventBus, store, data, ecs);
  return { eventBus, data, store, ecs, container, economy, prestige };
}

describe('EconomySystem & PrestigeSystem', () => {
  it('purchases upgrades and scales click damage', () => {
    const { store, economy } = setupEconomy();
    const baseDamage = economy.getClickDamage();
    store.update('test:grant', (s) => ({ ...s, currency: '100' }));

    expect(economy.buyUpgrade('upg_sharpened_edge')).toBe(true);
    expect(store.getState().upgradeLevels['upg_sharpened_edge']).toBe(1);
    expect(economy.getClickDamage()).toBeGreaterThan(baseDamage);
  });

  it('purchases helpers and increases total helper DPS', () => {
    const { store, economy } = setupEconomy();
    expect(economy.getTotalHelperDPS()).toBe(0);

    store.update('test:grant', (s) => ({ ...s, currency: '1000' }));
    expect(economy.buyHelper('helper_auto_drill')).toBe(true);
    expect(store.getState().helperCounts['helper_auto_drill']).toBe(1);
    expect(economy.getTotalHelperDPS()).toBeGreaterThan(0);
  });

  it('computes prestige shards and resets run with permanent multiplier', () => {
    const { store, prestige } = setupEconomy();
    expect(prestige.canPrestige()).toBe(false);

    store.update('test:earn', (s) => ({
      ...s,
      currency: '10000',
      stats: { ...s.stats, totalCurrencyEarned: '20000' },
    }));

    expect(prestige.canPrestige()).toBe(true);
    const pending = prestige.getPendingShards();
    expect(pending.gt(0)).toBe(true);

    expect(prestige.executePrestige()).toBe(true);
    const next = store.getState();
    expect(next.prestigeCount).toBe(1);
    expect(Selectors.prestigeShards(next).eq(pending)).toBe(true);
    expect(Selectors.prestigeMultiplier(next).gt(1)).toBe(true);
    expect(next.currency).toBe('0');
  });
});
