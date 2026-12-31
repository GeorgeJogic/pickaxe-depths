import { describe, expect, it, vi } from 'vitest';
import { Container } from '@core/Container';
import { EventBus } from '@core/EventBus';
import { GameStateStore, createInitialGameState } from '@core/GameState';
import { GameDataRegistry } from '@data/DataLoader';
import { ECSManager } from '@ecs/world';
import { EconomySystem } from '@gameplay/EconomySystem';
import { WeatherSystem } from '@gameplay/WeatherSystem';
import { WorldEventsSystem } from '@gameplay/WorldEventsSystem';

function setupWorldEvents() {
  const eventBus = new EventBus();
  const data = new GameDataRegistry();
  data.loadDefaults();
  const store = new GameStateStore(eventBus, createInitialGameState(), 5);
  const ecs = new ECSManager();
  const container = new Container();
  const economy = new EconomySystem(eventBus, store, data, ecs);
  const weather = new WeatherSystem();
  const worldEvents = new WorldEventsSystem(eventBus, store, data, economy, weather);
  economy.setWorldEvents(worldEvents);
  return { eventBus, data, store, ecs, container, economy, weather, worldEvents };
}

describe('WorldEventsSystem', () => {
  it('spawns and opens a treasure chest, awarding gold and 2x mining frenzy', () => {
    const { eventBus, store, economy, worldEvents } = setupWorldEvents();
    const openedSpy = vi.fn();
    eventBus.on('chest:opened', openedSpy);

    const baseDamage = economy.getClickDamage();
    worldEvents.spawnTreasureChest();
    expect(worldEvents.getActiveChest()).not.toBeNull();

    expect(worldEvents.openChest()).toBe(true);
    expect(openedSpy).toHaveBeenCalledTimes(1);
    expect(Number(store.getState().currency)).toBeGreaterThan(0);
    expect(worldEvents.getFrenzyRemaining()).toBe(15);
    expect(economy.getClickDamage()).toBe(baseDamage * 2);
  });

  it('activates 2x helper overdrive on lever pull and enforces cooldown', () => {
    const { economy, worldEvents } = setupWorldEvents();
    const baseRate = economy.getAutoRateMultiplier();

    expect(worldEvents.isLeverReady()).toBe(true);
    expect(worldEvents.pullLever()).toBe(true);
    expect(worldEvents.getOverdriveRemaining()).toBe(12);
    expect(economy.getAutoRateMultiplier()).toBe(baseRate * 2);
    expect(worldEvents.pullLever()).toBe(false);
  });

  it('spawns cave-in boulders and jams helpers if left unbroken', () => {
    const { container, economy, worldEvents } = setupWorldEvents();
    const baseRate = economy.getAutoRateMultiplier();

    worldEvents.triggerCaveIn();
    expect(worldEvents.getBoulders().length).toBeGreaterThanOrEqual(2);

    // Advance 10.5s so boulders expire and jam helpers
    worldEvents.execute({ world: {} as never, dt: 10.5, tick: 1, container });
    expect(worldEvents.getBoulders().length).toBe(0);
    expect(worldEvents.getJammedRemaining()).toBeGreaterThan(0);
    expect(economy.getAutoRateMultiplier()).toBe(baseRate * 0.5);
  });

  it('scales Rock Golem HP dynamically, slows helpers, and pays jackpot on defeat', () => {
    const { eventBus, store, economy, worldEvents } = setupWorldEvents();
    const defeatSpy = vi.fn();
    eventBus.on('golem:defeated', defeatSpy);

    const baseRate = economy.getAutoRateMultiplier();
    worldEvents.spawnRockGolem();
    const golem = worldEvents.getActiveGolem();
    expect(golem).not.toBeNull();
    expect(economy.getAutoRateMultiplier()).toBe(baseRate * 0.5);

    while (worldEvents.getActiveGolem() !== null) {
      worldEvents.hitGolem();
    }

    expect(defeatSpy).toHaveBeenCalledTimes(1);
    expect(Number(store.getState().currency)).toBeGreaterThan(0);
    expect(economy.getAutoRateMultiplier()).toBe(baseRate);
  });
});
