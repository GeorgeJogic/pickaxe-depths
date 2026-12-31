import { addComponent, addEntity, defineQuery, removeEntity, type IWorld } from 'bitecs';
import { Health, MineableOre, Position, Renderable } from '@ecs/components';
import type { GameDataRegistry } from '@data/DataLoader';

const oreQuery = defineQuery([MineableOre, Position, Health, Renderable]);

export interface OreSpawnConfig {
  readonly count: number;
  readonly shaftRadius: number;
  readonly minY: number;
  readonly maxY: number;
}

const DEFAULT_SPAWN_CONFIG: OreSpawnConfig = {
  count: 28,
  shaftRadius: 5.4,
  minY: -0.6,
  maxY: 4.8,
};

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function pickWeightedOreId(
  weights: Readonly<Record<string, number>>,
  rand: () => number,
): string {
  const entries = Object.entries(weights);
  const total = entries.reduce((sum, [, w]) => sum + w, 0);
  let roll = rand() * total;
  for (const [id, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return id;
  }
  return entries[0][0];
}

export function clearOreEntities(world: IWorld): void {
  const existing = oreQuery(world);
  for (let i = 0; i < existing.length; i++) {
    removeEntity(world, existing[i]);
  }
}

export function spawnLayerOres(
  world: IWorld,
  data: GameDataRegistry,
  layerId: string,
  config: OreSpawnConfig = DEFAULT_SPAWN_CONFIG,
): readonly number[] {
  clearOreEntities(world);

  const layer = data.getLayer(layerId);
  const rand = seededRandom((layer.depthIndex + 1) * 7919);
  const spawned: number[] = [];

  for (let i = 0; i < config.count; i++) {
    const oreId = pickWeightedOreId(layer.oreWeights, rand);
    const oreDef = data.getOre(oreId);
    const oreTypeIndex = data.getOreIndex(oreId);

    // Distribute veins around the full 360-degree shaft wall
    const angleSpread = Math.PI * 2;
    const baseAngle = -Math.PI * 0.5;
    const angle = baseAngle + (i / Math.max(1, config.count)) * angleSpread + (rand() - 0.5) * 0.14;
    const y = config.minY + rand() * (config.maxY - config.minY);
    const radialOffset = config.shaftRadius - 0.35 - rand() * 0.25;

    const eid = addEntity(world);
    addComponent(world, Position, eid);
    addComponent(world, MineableOre, eid);
    addComponent(world, Health, eid);
    addComponent(world, Renderable, eid);

    Position.x[eid] = Math.cos(angle) * radialOffset;
    Position.y[eid] = y;
    Position.z[eid] = Math.sin(angle) * radialOffset;

    MineableOre.oreTypeIndex[eid] = oreTypeIndex;
    MineableOre.tier[eid] = oreDef.tier;
    MineableOre.respawnTimer[eid] = 0;
    MineableOre.respawnDuration[eid] = oreDef.respawnSeconds;
    MineableOre.depleted[eid] = 0;
    MineableOre.claimedByEntity[eid] = 0;

    Health.current[eid] = oreDef.baseHealth;
    Health.max[eid] = oreDef.baseHealth;

    Renderable.meshTypeId[eid] = 1; // 1 = Ore Vein
    Renderable.variantId[eid] = Math.floor(rand() * 3);
    Renderable.scale[eid] = 0.75 + rand() * 0.45;
    Renderable.visible[eid] = 1;
    Renderable.dirty[eid] = 1;

    spawned.push(eid);
  }

  return spawned;
}
