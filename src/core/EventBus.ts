export interface GameEventMap {
  'engine:booted': { timestamp: number };
  'engine:tick': { tick: number; dt: number };
  'ore:mined': {
    entityId: number;
    oreId: string;
    amount: number;
    value: string;
    isCrit: boolean;
    source: 'player' | 'helper';
  };
  'ore:damaged': {
    entityId: number;
    oreId: string;
    damage: string;
    remainingHealth: string;
    maxHealth: string;
    isCrit: boolean;
  };
  'upgrade:purchased': {
    upgradeId: string;
    newLevel: number;
    cost: string;
  };
  'helper:purchased': {
    helperId: string;
    newCount: number;
    cost: string;
  };
  'tier:unlocked': {
    tier: number;
    pickaxeId: string;
    oreId: string;
  };
  'layer:entered': {
    layerId: string;
    depthIndex: number;
  };
  'prestige:started': {
    prestigeCount: number;
    shardsEarned: string;
    newMultiplier: string;
  };
  'state:changed': {
    reason: string;
  };
  'command:mine': {
    entityId: number;
    screenX?: number;
    screenY?: number;
  };
  'command:buyUpgrade': {
    upgradeId: string;
  };
  'command:buyHelper': {
    helperId: string;
  };
  'command:craftPickaxe': {
    pickaxeId: string;
  };
  'command:changeLayer': {
    layerId: string;
  };
  'command:prestige': Record<string, never>;
  'chest:spawned': {
    chestId: number;
    x: number;
    y: number;
    z: number;
  };
  'chest:opened': {
    goldReward: string;
    oreId: string;
    oreAmount: number;
    frenzySeconds: number;
    x: number;
    y: number;
    z: number;
  };
  'lever:pulled': {
    durationSeconds: number;
    cooldownSeconds: number;
    x: number;
    y: number;
    z: number;
  };
  'cavein:triggered': {
    boulderCount: number;
  };
  'boulder:shattered': {
    goldReward: string;
    oreId: string;
    x: number;
    y: number;
    z: number;
  };
  'golem:spawned': {
    maxHp: number;
    x: number;
    y: number;
    z: number;
  };
  'golem:damaged': {
    damage: number;
    remainingHp: number;
    maxHp: number;
    isCrit: boolean;
    x: number;
    y: number;
    z: number;
    screenX?: number;
    screenY?: number;
  };
  'golem:defeated': {
    goldReward: string;
    oreId: string;
    oreAmount: number;
    x: number;
    y: number;
    z: number;
  };
  'foreman:spoke': {
    message: string;
  };
}

export type EventKey = keyof GameEventMap;
export type EventHandler<K extends EventKey> = (payload: GameEventMap[K]) => void;

export class EventBus {
  private readonly listeners = new Map<EventKey, Set<EventHandler<EventKey>>>();

  on<K extends EventKey>(event: K, handler: EventHandler<K>): () => void {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    const wrapped = handler as EventHandler<EventKey>;
    set.add(wrapped);

    return () => {
      this.off(event, handler);
    };
  }

  once<K extends EventKey>(event: K, handler: EventHandler<K>): () => void {
    const unsubscribe = this.on(event, (payload) => {
      unsubscribe();
      handler(payload);
    });
    return unsubscribe;
  }

  off<K extends EventKey>(event: K, handler: EventHandler<K>): void {
    const set = this.listeners.get(event);
    if (!set) return;
    set.delete(handler as EventHandler<EventKey>);
    if (set.size === 0) {
      this.listeners.delete(event);
    }
  }

  emit<K extends EventKey>(event: K, payload: GameEventMap[K]): void {
    const set = this.listeners.get(event);
    if (!set || set.size === 0) return;

    for (const handler of Array.from(set)) {
      handler(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
