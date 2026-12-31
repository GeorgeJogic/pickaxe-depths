import { defineQuery } from 'bitecs';
import { Health, MineableOre } from '@ecs/components';
import type { SystemContext } from '@ecs/types';

const oreRespawnQuery = defineQuery([MineableOre, Health]);

export function oreRespawnSystem(ctx: SystemContext): void {
  const entities = oreRespawnQuery(ctx.world);
  for (let i = 0; i < entities.length; i++) {
    const eid = entities[i];
    if (MineableOre.depleted[eid] === 1) {
      MineableOre.respawnTimer[eid] -= ctx.dt;
      if (MineableOre.respawnTimer[eid] <= 0) {
        MineableOre.depleted[eid] = 0;
        MineableOre.respawnTimer[eid] = 0;
        Health.current[eid] = Health.max[eid];
      }
    }
  }
}
