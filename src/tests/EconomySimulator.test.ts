import { describe, expect, it } from 'vitest';
import { Container } from '@core/Container';
import { EventBus } from '@core/EventBus';
import { GameStateStore, createInitialGameState } from '@core/GameState';
import { GameDataRegistry } from '@data/DataLoader';
import { ECSManager } from '@ecs/world';
import { Tokens } from '@core/tokens';
import { EconomySystem } from '@gameplay/EconomySystem';
import { spawnLayerOres } from '@gameplay/OreSpawner';
import { oreRespawnSystem } from '@gameplay/OreRespawnSystem';
import { HelperAISystem } from '@ai/HelperAISystem';
import { syncHelpersFromState } from '@ai/HelperSpawner';

describe('EconomySimulator', () => {
  it('simulates helper mining ticks and earns gold over time', () => {
    const eventBus = new EventBus();
    const data = new GameDataRegistry();
    data.loadDefaults();
    const store = new GameStateStore(eventBus, createInitialGameState(), 5);
    const ecs = new ECSManager();
    const container = new Container();
    const economy = new EconomySystem(eventBus, store, data, ecs);
    const helperAI = new HelperAISystem();

    container.register(Tokens.EventBus, eventBus);
    container.register(Tokens.DataRegistry, data);
    container.register(Tokens.GameState, store);
    container.register(Tokens.Economy, economy);

    ecs.registerSystem({ name: 'HelperAI', priority: 10, execute: helperAI.execute });
    ecs.registerSystem({ name: 'OreRespawn', priority: 20, execute: oreRespawnSystem });

    spawnLayerOres(ecs.world, data, store.getState().currentLayerId);

    store.update('test:seed', (s) => ({ ...s, currency: '500' }));
    expect(economy.buyHelper('helper_auto_drill')).toBe(true);
    syncHelpersFromState(ecs.world, data, store.getState().helperCounts);

    const beforeEarned = Number(store.getState().stats.totalCurrencyEarned);
    for (let tick = 0; tick < 600; tick++) {
      ecs.step(1 / 60, tick, container);
    }

    const afterEarned = Number(store.getState().stats.totalCurrencyEarned);
    expect(afterEarned).toBeGreaterThan(beforeEarned);
  });
});
