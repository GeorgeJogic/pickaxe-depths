import { defineQuery, hasComponent, type IWorld } from 'bitecs';
import { CartPath, Drone, Health, MineableOre, Miner, Position, Velocity } from '@ecs/components';
import type { SystemContext } from '@ecs/types';
import { Tokens } from '@core/tokens';
import { NavigationGrid, type NavPoint } from './NavigationGrid';
import { claimBestOre, isValidOreTarget, releaseOreClaim } from './ClaimSystem';
import { HELPER_KIND_INDEX } from './HelperSpawner';

const drillQuery = defineQuery([Miner, Position]);
const cartQuery = defineQuery([Miner, CartPath, Position]);
const droneQuery = defineQuery([Miner, Drone, Position, Velocity]);

export const DRONE_STATE = {
  IDLE: 0,
  SEEK: 1,
  MINE: 2,
  HAUL: 3,
  RECHARGE: 4,
} as const;

const DEPOT_POS: NavPoint = { x: 0, y: 0.4, z: 0 };

export class HelperAISystem {
  private readonly navGrid = new NavigationGrid(3, 12, 3.85);
  private readonly dronePaths = new Map<number, NavPoint[]>();

  readonly execute = (ctx: SystemContext): void => {
    const { world, dt, container } = ctx;
    const data = container.resolve(Tokens.DataRegistry);
    const economy = container.resolve(Tokens.Economy);
    const eventBus = container.resolve(Tokens.EventBus);
    const rateMult = economy.getAutoRateMultiplier();

    const applyHelperHit = (helperEid: number, oreEid: number): boolean => {
      if (!isValidOreTarget(world, helperEid, oreEid)) return false;

      const oreDef = data.getOreByIndex(MineableOre.oreTypeIndex[oreEid]);
      const damage = Math.max(1, Math.round(Miner.damage[helperEid]));
      const nextHealth = Math.max(0, Health.current[oreEid] - damage);
      Health.current[oreEid] = nextHealth;

      if (nextHealth <= 0) {
        MineableOre.depleted[oreEid] = 1;
        MineableOre.respawnTimer[oreEid] = MineableOre.respawnDuration[oreEid];
        releaseOreClaim(world, helperEid, oreEid);
        Miner.targetEntity[helperEid] = 0;

        const earned = economy.awardHelperOre(oreDef.id, 1);
        eventBus.emit('ore:mined', {
          entityId: oreEid,
          oreId: oreDef.id,
          amount: 1,
          value: earned.toJSON(),
          isCrit: false,
          source: 'helper',
        });
        return true;
      }

      return false;
    };

    // 1. Update Auto-Drills (stationary platform-mounted miners)
    const miners = drillQuery(world);
    for (let i = 0; i < miners.length; i++) {
      const eid = miners[i];
      if (Miner.helperTypeIndex[eid] !== HELPER_KIND_INDEX.drill) continue;

      let target = Miner.targetEntity[eid];
      if (!isValidOreTarget(world, eid, target)) {
        releaseOreClaim(world, eid, target);
        target = claimBestOre(world, data, eid, Position.x[eid], Position.y[eid], Position.z[eid], 12);
        Miner.targetEntity[eid] = target;
      }

      if (target !== 0) {
        Miner.cooldown[eid] -= dt * Miner.attackRate[eid] * rateMult;
        if (Miner.cooldown[eid] <= 0) {
          Miner.cooldown[eid] = 1.0;
          applyHelperHit(eid, target);
        }
      }
    }

    // 2. Update Minecarts (circular rail patrol + ore extraction)
    const carts = cartQuery(world);
    const railRadius = 3.05;
    const circumference = Math.PI * 2 * railRadius;
    for (let i = 0; i < carts.length; i++) {
      const eid = carts[i];
      const deltaProgress = (CartPath.speed[eid] * dt * CartPath.direction[eid]) / circumference;
      let nextProgress = (CartPath.progress[eid] + deltaProgress) % 1;
      if (nextProgress < 0) nextProgress += 1;
      CartPath.progress[eid] = nextProgress;

      const angle = nextProgress * Math.PI * 2;
      Position.x[eid] = Math.cos(angle) * railRadius;
      Position.y[eid] = -0.92;
      Position.z[eid] = Math.sin(angle) * railRadius;

      let target = Miner.targetEntity[eid];
      if (!isValidOreTarget(world, eid, target)) {
        releaseOreClaim(world, eid, target);
        target = claimBestOre(world, data, eid, Position.x[eid], Position.y[eid], Position.z[eid], 9.5);
        Miner.targetEntity[eid] = target;
      }

      if (target !== 0) {
        Miner.cooldown[eid] -= dt * Miner.attackRate[eid] * rateMult;
        if (Miner.cooldown[eid] <= 0) {
          Miner.cooldown[eid] = 1.0;
          applyHelperHit(eid, target);
        }
      }
    }

    // 3. Update Mining Drones (FSM: Idle -> Seek (A*) -> Mine -> Haul -> Idle + Boids Separation)
    const drones = droneQuery(world);
    for (const cachedEid of this.dronePaths.keys()) {
      if (!hasComponent(world, Drone, cachedEid)) {
        this.dronePaths.delete(cachedEid);
      }
    }
    for (let i = 0; i < drones.length; i++) {
      const eid = drones[i];
      Drone.hoverPhase[eid] += dt * 3.2;

      const state = Drone.state[eid];
      let target = Miner.targetEntity[eid];

      if (state === DRONE_STATE.IDLE) {
        releaseOreClaim(world, eid, target);
        target = claimBestOre(world, data, eid, Position.x[eid], Position.y[eid], Position.z[eid], 18);
        Miner.targetEntity[eid] = target;

        if (target !== 0) {
          const orePos = this.getStandOffPosition(world, target);
          const path = this.navGrid.findPath(
            { x: Position.x[eid], y: Position.y[eid], z: Position.z[eid] },
            orePos,
          );
          this.dronePaths.set(eid, path);
          Drone.state[eid] = DRONE_STATE.SEEK;
        }
      } else if (state === DRONE_STATE.SEEK) {
        if (!isValidOreTarget(world, eid, target)) {
          releaseOreClaim(world, eid, target);
          Miner.targetEntity[eid] = 0;
          this.dronePaths.delete(eid);
          Drone.state[eid] = DRONE_STATE.IDLE;
          continue;
        }

        const path = this.dronePaths.get(eid);
        const waypoint = path && path.length > 0 ? path[0] : this.getStandOffPosition(world, target);
        const arrived = this.steerDroneToward(eid, waypoint, drones, dt, 0.45);
        if (arrived) {
          if (path && path.length > 1) {
            path.shift();
          } else {
            this.dronePaths.delete(eid);
            Drone.state[eid] = DRONE_STATE.MINE;
            Miner.cooldown[eid] = 0.2;
          }
        }
      } else if (state === DRONE_STATE.MINE) {
        if (!isValidOreTarget(world, eid, target)) {
          releaseOreClaim(world, eid, target);
          Miner.targetEntity[eid] = 0;
          Drone.state[eid] =
            Drone.cargoAmount[eid] >= Drone.cargoCapacity[eid]
              ? DRONE_STATE.HAUL
              : DRONE_STATE.IDLE;
          continue;
        }

        // Hover near ore while mining
        const standOff = this.getStandOffPosition(world, target);
        this.steerDroneToward(eid, standOff, drones, dt, 0.25);

        Miner.cooldown[eid] -= dt * Miner.attackRate[eid] * rateMult;
        if (Miner.cooldown[eid] <= 0) {
          Miner.cooldown[eid] = 1.0;
          const broke = applyHelperHit(eid, target);
          if (broke) {
            Drone.cargoAmount[eid] += 1;
            if (Drone.cargoAmount[eid] >= Drone.cargoCapacity[eid]) {
              const pathHome = this.navGrid.findPath(
                { x: Position.x[eid], y: Position.y[eid], z: Position.z[eid] },
                DEPOT_POS,
              );
              this.dronePaths.set(eid, pathHome);
              Drone.state[eid] = DRONE_STATE.HAUL;
            } else {
              Drone.state[eid] = DRONE_STATE.IDLE;
            }
          }
        }
      } else if (state === DRONE_STATE.HAUL) {
        const path = this.dronePaths.get(eid);
        const waypoint = path && path.length > 0 ? path[0] : DEPOT_POS;
        const arrived = this.steerDroneToward(eid, waypoint, drones, dt, 0.65);
        if (arrived) {
          if (path && path.length > 1) {
            path.shift();
          } else {
            this.dronePaths.delete(eid);
            Drone.cargoAmount[eid] = 0;
            Drone.state[eid] = DRONE_STATE.IDLE;
          }
        }
      }
    }
  };

  private getStandOffPosition(world: IWorld, oreEid: number): NavPoint {
    if (!hasComponent(world, Position, oreEid)) return DEPOT_POS;
    const ox = Position.x[oreEid];
    const oy = Position.y[oreEid];
    const oz = Position.z[oreEid];
    const len = Math.sqrt(ox * ox + oz * oz) || 1;
    // Stand 1.35 units inward from the shaft wall
    const scale = Math.max(1.2, len - 1.35) / len;
    return { x: ox * scale, y: oy, z: oz * scale };
  }

  private steerDroneToward(
    eid: number,
    target: NavPoint,
    allDrones: ArrayLike<number>,
    dt: number,
    arrivalRadius: number,
  ): boolean {
    const px = Position.x[eid];
    const py = Position.y[eid];
    const pz = Position.z[eid];

    const dx = target.x - px;
    const dy = target.y - py;
    const dz = target.z - pz;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

    if (dist <= arrivalRadius) {
      Velocity.x[eid] *= 0.8;
      Velocity.y[eid] *= 0.8;
      Velocity.z[eid] *= 0.8;
      return true;
    }

    const speed = Drone.speed[eid];
    let vx = (dx / dist) * speed;
    let vy = (dy / dist) * speed;
    let vz = (dz / dist) * speed;

    // Crowd separation so multiple drones never stack on top of each other
    const sepRadius = 1.15;
    for (let j = 0; j < allDrones.length; j++) {
      const other = allDrones[j];
      if (other === eid) continue;
      const sx = px - Position.x[other];
      const sy = py - Position.y[other];
      const sz = pz - Position.z[other];
      const sDistSq = sx * sx + sy * sy + sz * sz;
      if (sDistSq > 0.0001 && sDistSq < sepRadius * sepRadius) {
        const sDist = Math.sqrt(sDistSq);
        const push = ((sepRadius - sDist) / sepRadius) * 3.5;
        vx += (sx / sDist) * push;
        vy += (sy / sDist) * push;
        vz += (sz / sDist) * push;
      }
    }

    Velocity.x[eid] = vx;
    Velocity.y[eid] = vy;
    Velocity.z[eid] = vz;

    Position.x[eid] = px + vx * dt;
    Position.y[eid] = py + vy * dt;
    Position.z[eid] = pz + vz * dt;
    return false;
  }
}
