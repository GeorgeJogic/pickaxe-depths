import type { Container } from './Container';
import type { ECSManager } from '@ecs/world';
import type { SystemRegistration } from '@ecs/types';
import type { GameDataRegistry } from '@data/DataLoader';

export interface GamePlugin {
  readonly id: string;
  readonly version: string;
  readonly systems?: readonly SystemRegistration[];
  readonly components?: Readonly<Record<string, unknown>>;
  readonly registerData?: (registry: GameDataRegistry) => void;
  readonly init?: (container: Container) => void;
  readonly mountUI?: (root: HTMLElement, container: Container) => void;
  readonly dispose?: () => void;
}

export class PluginManager {
  private readonly plugins = new Map<string, GamePlugin>();
  private readonly container: Container;
  private readonly ecs: ECSManager;
  private readonly dataRegistry: GameDataRegistry;

  constructor(container: Container, ecs: ECSManager, dataRegistry: GameDataRegistry) {
    this.container = container;
    this.ecs = ecs;
    this.dataRegistry = dataRegistry;
  }

  registerPlugin(plugin: GamePlugin): void {
    if (this.plugins.has(plugin.id)) {
      throw new Error(`Plugin already registered: ${plugin.id}`);
    }

    if (plugin.registerData) {
      plugin.registerData(this.dataRegistry);
    }

    if (plugin.systems) {
      for (const sys of plugin.systems) {
        this.ecs.registerSystem(sys);
      }
    }

    if (plugin.init) {
      plugin.init(this.container);
    }

    this.plugins.set(plugin.id, plugin);
  }

  mountAllUI(root: HTMLElement): void {
    for (const plugin of this.plugins.values()) {
      if (plugin.mountUI) {
        plugin.mountUI(root, this.container);
      }
    }
  }

  disposeAll(): void {
    for (const plugin of this.plugins.values()) {
      if (plugin.dispose) {
        plugin.dispose();
      }
    }
    this.plugins.clear();
  }

  listPlugins(): readonly string[] {
    return Array.from(this.plugins.keys());
  }
}