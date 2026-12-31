import { describe, expect, it, vi } from 'vitest';
import { Container } from '@core/Container';
import { EventBus } from '@core/EventBus';
import { PluginManager, type GamePlugin } from '@core/PluginManager';
import { GameDataRegistry } from '@data/DataLoader';
import { ECSManager } from '@ecs/world';

describe('EventBus & PluginManager', () => {
  it('delivers and unsubscribes typed events', () => {
    const bus = new EventBus();
    const handler = vi.fn();
    const unsub = bus.on('engine:booted', handler);

    bus.emit('engine:booted', { timestamp: 123 });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ timestamp: 123 });

    unsub();
    bus.emit('engine:booted', { timestamp: 456 });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('registers, lists, and disposes plugins cleanly', () => {
    const container = new Container();
    const ecs = new ECSManager();
    const data = new GameDataRegistry();
    data.loadDefaults();
    const manager = new PluginManager(container, ecs, data);

    const initSpy = vi.fn();
    const disposeSpy = vi.fn();
    const plugin: GamePlugin = {
      id: 'test.sample',
      version: '1.0.0',
      init: initSpy,
      dispose: disposeSpy,
    };

    manager.registerPlugin(plugin);
    expect(initSpy).toHaveBeenCalledTimes(1);
    expect(manager.listPlugins()).toContain('test.sample');
    expect(() => manager.registerPlugin(plugin)).toThrow();

    manager.disposeAll();
    expect(disposeSpy).toHaveBeenCalledTimes(1);
    expect(manager.listPlugins()).toHaveLength(0);
  });
});
