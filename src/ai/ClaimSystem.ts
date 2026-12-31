import { defineQuery, hasComponent, type IWorld } from 'bitecs';
import { Health, MineableOre, Position } from '@ecs/components';
import type { GameDataRegistry } from '@data/DataLoader';

const oreQuery = defineQuery([MineableOre, Position, Health]);

export function releaseOreClaim(world: IWorld, helperEid: number, oreEid: number): void {
  if (oreEid === 0) return;
  if (hasComponent(world, MineableOre, oreEid) && MineableOre.claimedByEntity[oreEid] === helperEid) {
    MineableOre.claimedByEntity[oreEid] = 0;
  }
}

export function clearAllOreClaims(world: IWorld): void {
  const ores = oreQuery(world);
  for (let i = 0; i < ores.length; i++) {
    MineableOre.claimedByEntity[ores[i]] = 0;
  }
}

export function isValidOreTarget(world: IWorld, helperEid: number, oreEid: number): boolean {
  if (oreEid === 0) return false;
  if (!hasComponent(world, MineableOre, oreEid) || !hasComponent(world, Health, oreEid)) {
    return false;
  }
  if (MineableOre.depleted[oreEid] === 1 || Health.current[oreEid] <= 0) {
    return false;
  }
  const claimedBy = MineableOre.claimedByEntity[oreEid];
  return claimedBy === 0 || claimedBy === helperEid;
}

/**
 * Utility-based target selection: scores unclaimed ores within sensorRadius
 * by tier/value relative to distance, then atomically claims the best vein.
 */
export function claimBestOre(
  world: IWorld,
  data: GameDataRegistry,
  helperEid: number,
  originX: number,
  originY: number,
  originZ: number,
  sensorRadius = 18,
): number {
  const ores = oreQuery(world);
  let bestEid = 0;
  let bestScore = -Infinity;

  for (let i = 0; i < ores.length; i++) {
    const eid = ores[i];
    if (MineableOre.depleted[eid] === 1 || Health.current[eid] <= 0) continue;

    const claimedBy = MineableOre.claimedByEntity[eid];
    if (claimedBy !== 0 && claimedBy !== helperEid) continue;

    const dx = Position.x[eid] - originX;
    const dy = Position.y[eid] - originY;
    const dz = Position.z[eid] - originZ;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (dist > sensorRadius) continue;

    const oreDef = data.getOreByIndex(MineableOre.oreTypeIndex[eid]);
    const hpRatio = Health.current[eid] / Math.max(1, Health.max[eid]);
    // Prefer higher-tier, closer, and partially damaged veins
    const score = oreDef.tier * 2.5 + (1 - hpRatio) * 1.5 - dist * 0.45;

    if (score > bestScore) {
      bestScore = score;
      bestEid = eid;
    }
  }

  if (bestEid !== 0) {
    MineableOre.claimedByEntity[bestEid] = helperEid;
  }

  return bestEid;
}
