import { addComponent, addEntity, defineQuery, type IWorld } from 'bitecs';
import { CartPath, Drone, Miner, Position, Renderable, Velocity } from '@ecs/components';
import type { GameDataRegistry } from '@data/DataLoader';
import type { HelperDef } from '@data/schemas';

const helperQuery = defineQuery([Miner, Position, Renderable]);

export const HELPER_MESH_TYPE = {
  drill: 2,
  cart: 3,
  drone: 4,
} as const;

export const HELPER_KIND_INDEX = {
  drill: 0,
  cart: 1,
  drone: 2,
} as const;

export function spawnHelperEntity(
  world: IWorld,
  def: HelperDef,
  existingCountOfKind: number,
): number {
  const eid = addEntity(world);
  addComponent(world, Position, eid);
  addComponent(world, Velocity, eid);
  addComponent(world, Miner, eid);
  addComponent(world, Renderable, eid);

  Miner.damage[eid] = def.baseDamage;
  Miner.attackRate[eid] = def.attackRate;
  Miner.cooldown[eid] = 0;
  Miner.targetEntity[eid] = 0;
  Miner.helperTypeIndex[eid] = HELPER_KIND_INDEX[def.kind];

  Renderable.meshTypeId[eid] = HELPER_MESH_TYPE[def.kind];
  Renderable.variantId[eid] = existingCountOfKind;
  Renderable.scale[eid] = 1.0;
  Renderable.visible[eid] = 1;
  Renderable.dirty[eid] = 1;

  if (def.kind === 'drill') {
    // Mount drills along the front rim of the wooden platform
    const spread = Math.PI * 0.9;
    const angle = -Math.PI * 0.5 - spread * 0.5 + ((existingCountOfKind * 0.27) % 1) * spread;
    Position.x[eid] = Math.cos(angle) * 2.65;
    Position.y[eid] = -0.75;
    Position.z[eid] = Math.sin(angle) * 2.65;
  } else if (def.kind === 'cart') {
    addComponent(world, CartPath, eid);
    const startProgress = (existingCountOfKind * 0.23) % 1;
    const angle = startProgress * Math.PI * 2;
    const railRadius = 3.05;
    Position.x[eid] = Math.cos(angle) * railRadius;
    Position.y[eid] = -0.92;
    Position.z[eid] = Math.sin(angle) * railRadius;

    CartPath.pathIndex[eid] = 0;
    CartPath.progress[eid] = startProgress;
    CartPath.speed[eid] = def.moveSpeed;
    CartPath.direction[eid] = existingCountOfKind % 2 === 0 ? 1 : -1;
  } else {
    addComponent(world, Drone, eid);
    const angle = (existingCountOfKind * 1.15) % (Math.PI * 2);
    Position.x[eid] = Math.cos(angle) * 2.4;
    Position.y[eid] = 1.6 + (existingCountOfKind % 3) * 0.6;
    Position.z[eid] = Math.sin(angle) * 2.4 - 0.8;

    Drone.state[eid] = 0; // Idle
    Drone.speed[eid] = def.moveSpeed;
    Drone.hoverPhase[eid] = existingCountOfKind * 1.3;
    Drone.cargoAmount[eid] = 0;
    Drone.cargoCapacity[eid] = 3;
  }

  return eid;
}

export function syncHelpersFromState(
  world: IWorld,
  data: GameDataRegistry,
  helperCounts: Readonly<Record<string, number>>,
): void {
  const existing = helperQuery(world);
  const currentByKind: Record<number, number> = { 0: 0, 1: 0, 2: 0 };

  for (let i = 0; i < existing.length; i++) {
    const kindIdx = Miner.helperTypeIndex[existing[i]];
    currentByKind[kindIdx] = (currentByKind[kindIdx] ?? 0) + 1;
  }

  for (const def of data.getAllHelpers()) {
    const desired = helperCounts[def.id] ?? 0;
    const kindIdx = HELPER_KIND_INDEX[def.kind];
    let have = currentByKind[kindIdx] ?? 0;
    while (have < desired) {
      spawnHelperEntity(world, def, have);
      have++;
    }
    currentByKind[kindIdx] = have;
  }
}
