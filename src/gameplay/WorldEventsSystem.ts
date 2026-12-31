import { BigNumber } from '@core/BigNumber';
import type { EventBus } from '@core/EventBus';
import { GameStateStore, Selectors } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import type { SystemContext } from '@ecs/types';
import { Tokens } from '@core/tokens';
import type { EconomySystem } from './EconomySystem';
import type { WeatherSystem } from './WeatherSystem';

export interface TreasureChestState {
  readonly id: number;
  x: number;
  y: number;
  z: number;
  remainingSeconds: number;
  opened: boolean;
  openAnimTimer: number;
}

export interface HazardBoulderState {
  readonly id: number;
  x: number;
  y: number;
  z: number;
  hp: number;
  maxHp: number;
  remainingSeconds: number;
  hitFlash: number;
}

export interface RockGolemState {
  readonly id: number;
  x: number;
  y: number;
  z: number;
  targetX: number;
  targetZ: number;
  hp: number;
  maxHp: number;
  hitFlash: number;
  knockbackTimer: number;
  stompTimer: number;
}

export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export const LEVER_POSITION: WorldPoint = { x: -2.25, y: -1.02, z: -0.65 };
export const FOREMAN_POSITION: WorldPoint = { x: 2.05, y: -1.02, z: 0.75 };

export class WorldEventsSystem {
  private readonly eventBus: EventBus;
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;
  private readonly economy: EconomySystem;
  private readonly weather: WeatherSystem;

  private nextId = 1;
  private chestSpawnTimer = 20;
  private caveInTimer = 55;
  private golemSpawnTimer = 35;
  private lastWeather = 'calm';

  private activeChest: TreasureChestState | null = null;
  private boulders: HazardBoulderState[] = [];
  private activeGolem: RockGolemState | null = null;

  private frenzyTimer = 0;
  private overdriveTimer = 0;
  private leverCooldown = 0;
  private leverPullAnim = 0;
  private jammedTimer = 0;

  constructor(
    eventBus: EventBus,
    store: GameStateStore,
    data: GameDataRegistry,
    economy: EconomySystem,
    weather: WeatherSystem,
  ) {
    this.eventBus = eventBus;
    this.store = store;
    this.data = data;
    this.economy = economy;
    this.weather = weather;
  }

  getActiveChest(): Readonly<TreasureChestState> | null {
    return this.activeChest;
  }

  getBoulders(): readonly Readonly<HazardBoulderState>[] {
    return this.boulders;
  }

  getActiveGolem(): Readonly<RockGolemState> | null {
    return this.activeGolem;
  }

  getFrenzyRemaining(): number {
    return this.frenzyTimer;
  }

  getOverdriveRemaining(): number {
    return this.overdriveTimer;
  }

  getLeverCooldown(): number {
    return this.leverCooldown;
  }

  getLeverPullAnim(): number {
    return this.leverPullAnim;
  }

  getJammedRemaining(): number {
    return this.jammedTimer;
  }

  isLeverReady(): boolean {
    return this.leverCooldown <= 0 && this.overdriveTimer <= 0;
  }

  readonly execute = (ctx: SystemContext): void => {
    const dt = ctx.dt;

    // Decay active buffs & cooldowns
    if (this.frenzyTimer > 0) this.frenzyTimer = Math.max(0, this.frenzyTimer - dt);
    if (this.overdriveTimer > 0) this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);
    if (this.leverCooldown > 0) this.leverCooldown = Math.max(0, this.leverCooldown - dt);
    if (this.leverPullAnim > 0) this.leverPullAnim = Math.max(0, this.leverPullAnim - dt * 2.5);
    if (this.jammedTimer > 0) this.jammedTimer = Math.max(0, this.jammedTimer - dt);

    // 1. Treasure Chest lifecycle
    if (this.activeChest) {
      if (this.activeChest.opened) {
        this.activeChest.openAnimTimer -= dt;
        if (this.activeChest.openAnimTimer <= 0) {
          this.activeChest = null;
        }
      } else {
        this.activeChest.remainingSeconds -= dt;
        if (this.activeChest.remainingSeconds <= 0) {
          this.activeChest = null;
        }
      }
    } else {
      this.chestSpawnTimer -= dt;
      if (this.chestSpawnTimer <= 0) {
        this.spawnTreasureChest();
        this.chestSpawnTimer = 45 + Math.random() * 30;
      }
    }

    // 2. Cave-In triggers (on WeatherSystem entering 'tremor' or periodically on Layer 2+)
    const currentWeather = this.weather.getCurrentWeather();
    if (currentWeather === 'tremor' && this.lastWeather !== 'tremor' && this.boulders.length === 0) {
      this.triggerCaveIn();
    }
    this.lastWeather = currentWeather;

    const layer = this.data.getLayer(this.store.getState().currentLayerId);
    if (layer.depthIndex >= 1 && this.boulders.length === 0) {
      this.caveInTimer -= dt;
      if (this.caveInTimer <= 0) {
        this.triggerCaveIn();
        this.caveInTimer = 55 + Math.random() * 25;
      }
    }

    // Update boulders
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const b = this.boulders[i];
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt * 6);
      b.remainingSeconds -= dt;
      if (b.remainingSeconds <= 0) {
        this.boulders.splice(i, 1);
        this.jammedTimer = 8;
      }
    }

    // 3. Rock Golem lifecycle (Tier 2+ or Layer 2+)
    const state = this.store.getState();
    const pickaxe = this.data.getPickaxe(state.equippedPickaxeId);
    const golemUnlocked = pickaxe.tier >= 2 || layer.depthIndex >= 1;

    if (this.activeGolem) {
      this.updateGolem(this.activeGolem, dt, ctx);
    } else if (golemUnlocked) {
      this.golemSpawnTimer -= dt;
      if (this.golemSpawnTimer <= 0) {
        this.spawnRockGolem();
        this.golemSpawnTimer = 45 + Math.random() * 20;
      }
    }
  };

  spawnTreasureChest(): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.1 + Math.random() * 1.0;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const y = -1.02;

    const chest: TreasureChestState = {
      id: this.nextId++,
      x,
      y,
      z,
      remainingSeconds: 30,
      opened: false,
      openAnimTimer: 0,
    };
    this.activeChest = chest;
    this.eventBus.emit('chest:spawned', { chestId: chest.id, x, y, z });
  }

  openChest(): boolean {
    if (!this.activeChest || this.activeChest.opened) return false;
    const chest = this.activeChest;
    chest.opened = true;
    chest.openAnimTimer = 1.1;

    const state = this.store.getState();
    const layer = this.data.getLayer(state.currentLayerId);
    const orePool = Object.keys(layer.oreWeights);
    const oreId = orePool[Math.floor(Math.random() * orePool.length)] ?? 'ore_stone';
    const oreAmount = 2 + layer.depthIndex;

    const incomeBase = Math.max(
      25,
      this.economy.getClickDamage() * 8 + this.economy.getTotalHelperDPS() * 12,
    );
    const goldReward = new BigNumber(Math.round(incomeBase * (1 + layer.depthIndex * 0.5)));

    this.store.update('chest:open', (s) => {
      const totalStored = Object.values(s.inventory.ores).reduce((a, b) => a + b, 0);
      const addQty = Math.max(0, Math.min(oreAmount, s.inventory.capacity - totalStored));
      const nextOres =
        addQty > 0
          ? { ...s.inventory.ores, [oreId]: (s.inventory.ores[oreId] ?? 0) + addQty }
          : s.inventory.ores;

      return {
        ...s,
        currency: Selectors.currency(s).add(goldReward).toJSON(),
        inventory: { ...s.inventory, ores: nextOres },
        stats: {
          ...s.stats,
          totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned)
            .add(goldReward)
            .toJSON(),
        },
      };
    });

    this.frenzyTimer = 15;
    this.eventBus.emit('chest:opened', {
      goldReward: goldReward.toJSON(),
      oreId,
      oreAmount,
      frenzySeconds: 15,
      x: chest.x,
      y: chest.y,
      z: chest.z,
    });
    return true;
  }

  pullLever(): boolean {
    if (!this.isLeverReady()) return false;
    this.overdriveTimer = 12;
    this.leverCooldown = 45;
    this.leverPullAnim = 1.0;

    this.eventBus.emit('lever:pulled', {
      durationSeconds: 12,
      cooldownSeconds: 45,
      x: LEVER_POSITION.x,
      y: LEVER_POSITION.y,
      z: LEVER_POSITION.z,
    });
    return true;
  }

  triggerCaveIn(): void {
    const count = 2 + (Math.random() < 0.5 ? 1 : 0);
    const maxHp = Math.max(12, Math.round(this.economy.getClickDamage() * 2.8));

    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.7;
      const radius = 1.65 + Math.random() * 0.65;
      this.boulders.push({
        id: this.nextId++,
        x: Math.cos(angle) * radius,
        y: -0.78,
        z: Math.sin(angle) * radius,
        hp: maxHp,
        maxHp,
        remainingSeconds: 10,
        hitFlash: 0,
      });
    }

    this.eventBus.emit('cavein:triggered', { boulderCount: count });
  }

  hitBoulder(boulderId: number): boolean {
    const idx = this.boulders.findIndex((b) => b.id === boulderId);
    if (idx === -1) return false;
    const boulder = this.boulders[idx];
    const dmg = Math.max(1, Math.round(this.economy.getClickDamage()));
    boulder.hp = Math.max(0, boulder.hp - dmg);
    boulder.hitFlash = 1.0;

    if (boulder.hp <= 0) {
      const state = this.store.getState();
      const layer = this.data.getLayer(state.currentLayerId);
      const oreId = Object.keys(layer.oreWeights)[0] ?? 'ore_stone';
      const goldReward = new BigNumber(Math.max(15, Math.round(this.economy.getClickDamage() * 3.5)));

      this.store.update('cavein:shatter', (s) => {
        const totalStored = Object.values(s.inventory.ores).reduce((a, b) => a + b, 0);
        const nextOres =
          totalStored < s.inventory.capacity
            ? { ...s.inventory.ores, [oreId]: (s.inventory.ores[oreId] ?? 0) + 1 }
            : s.inventory.ores;
        return {
          ...s,
          currency: Selectors.currency(s).add(goldReward).toJSON(),
          inventory: { ...s.inventory, ores: nextOres },
          stats: {
            ...s.stats,
            totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned)
              .add(goldReward)
              .toJSON(),
          },
        };
      });

      this.boulders.splice(idx, 1);
      this.eventBus.emit('boulder:shattered', {
        goldReward: goldReward.toJSON(),
        oreId,
        x: boulder.x,
        y: boulder.y,
        z: boulder.z,
      });
    }
    return true;
  }

  spawnRockGolem(): void {
    if (this.activeGolem) return;
    const maxHp = Math.max(
      40,
      Math.round(this.economy.getClickDamage() * 8 + this.economy.getTotalHelperDPS() * 5),
    );
    const angle = Math.random() * Math.PI * 2;
    const x = Math.cos(angle) * 2.1;
    const z = Math.sin(angle) * 2.1;

    this.activeGolem = {
      id: this.nextId++,
      x,
      y: -1.02,
      z,
      targetX: -x * 0.6,
      targetZ: -z * 0.6,
      hp: maxHp,
      maxHp,
      hitFlash: 0,
      knockbackTimer: 0,
      stompTimer: 1.5,
    };

    this.eventBus.emit('golem:spawned', { maxHp, x, y: -1.02, z });
  }

  private updateGolem(golem: RockGolemState, dt: number, ctx: SystemContext): void {
    if (golem.hitFlash > 0) golem.hitFlash = Math.max(0, golem.hitFlash - dt * 6);
    if (golem.knockbackTimer > 0) golem.knockbackTimer = Math.max(0, golem.knockbackTimer - dt * 5);

    const dx = golem.targetX - golem.x;
    const dz = golem.targetZ - golem.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.25) {
      const nextAngle = Math.random() * Math.PI * 2;
      golem.targetX = Math.cos(nextAngle) * 1.9;
      golem.targetZ = Math.sin(nextAngle) * 1.9;
    } else {
      const speed = 0.72;
      golem.x += (dx / dist) * speed * dt;
      golem.z += (dz / dist) * speed * dt;
    }

    golem.stompTimer -= dt;
    if (golem.stompTimer <= 0) {
      golem.stompTimer = 2.2;
      if (ctx.container.has(Tokens.Renderer)) {
        ctx.container.resolve(Tokens.Renderer).cameraController.addShake(0.05);
      }
    }
  }

  hitGolem(screenX?: number, screenY?: number): boolean {
    if (!this.activeGolem) return false;
    const golem = this.activeGolem;
    const isCrit = Math.random() < this.economy.getCritChance();
    const base = this.economy.getClickDamage();
    const damage = Math.max(1, Math.round(isCrit ? base * this.economy.getCritMultiplier() : base));

    golem.hp = Math.max(0, golem.hp - damage);
    golem.hitFlash = 1.0;
    golem.knockbackTimer = 1.0;

    this.eventBus.emit('golem:damaged', {
      damage,
      remainingHp: golem.hp,
      maxHp: golem.maxHp,
      isCrit,
      x: golem.x,
      y: golem.y + 0.75,
      z: golem.z,
      screenX,
      screenY,
    });

    if (golem.hp <= 0) {
      const state = this.store.getState();
      const layer = this.data.getLayer(state.currentLayerId);
      const orePool = Object.keys(layer.oreWeights);
      const rareOreId = orePool[orePool.length - 1] ?? 'ore_stone';
      const oreAmount = 3;
      const goldReward = new BigNumber(Math.max(120, Math.round(golem.maxHp * 1.8)));

      this.store.update('golem:defeat', (s) => {
        const totalStored = Object.values(s.inventory.ores).reduce((a, b) => a + b, 0);
        const addQty = Math.max(0, Math.min(oreAmount, s.inventory.capacity - totalStored));
        const nextOres =
          addQty > 0
            ? { ...s.inventory.ores, [rareOreId]: (s.inventory.ores[rareOreId] ?? 0) + addQty }
            : s.inventory.ores;

        return {
          ...s,
          currency: Selectors.currency(s).add(goldReward).toJSON(),
          inventory: { ...s.inventory, ores: nextOres },
          stats: {
            ...s.stats,
            totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned)
              .add(goldReward)
              .toJSON(),
          },
        };
      });

      this.activeGolem = null;
      this.eventBus.emit('golem:defeated', {
        goldReward: goldReward.toJSON(),
        oreId: rareOreId,
        oreAmount,
        x: golem.x,
        y: golem.y + 0.6,
        z: golem.z,
      });
    }

    return true;
  }

  getForemanHint(): string {
    const state = this.store.getState();
    const pickaxes = this.data.getAllPickaxes();
    const currentIdx = pickaxes.findIndex((p) => p.id === state.equippedPickaxeId);
    const nextPickaxe = currentIdx >= 0 ? pickaxes[currentIdx + 1] : undefined;

    if (this.activeGolem) {
      return 'Watch out! A Rock Golem is disrupting our helpers — strike it down!';
    }
    if (this.boulders.length > 0) {
      return 'Cave-In boulders on the rim! Shatter them before they jam our drills!';
    }
    if (this.activeChest && !this.activeChest.opened) {
      return 'Look sharp! A glowing Treasure Chest landed on the platform — grab it!';
    }
    if (nextPickaxe && this.economy.canCraftPickaxe(nextPickaxe.id)) {
      return `You have enough Gold & Ores to craft the ${nextPickaxe.name} in the Pickaxes tab!`;
    }
    if (this.isLeverReady() && Object.values(state.helperCounts).some((c) => c > 0)) {
      return 'The Overcharge Lever is green! Pull it to double helper attack speed for 12s.';
    }
    if ((state.helperCounts['helper_auto_drill'] ?? 0) === 0) {
      return 'Save 75g and deploy an Auto-Drill in the Helpers tab to automate mining!';
    }
    return 'Keep swinging, miner! Walk around the platform with WASD and check Quests for bonus Gold.';
  }

  talkToForeman(): void {
    this.eventBus.emit('foreman:spoke', { message: this.getForemanHint() });
  }
}
