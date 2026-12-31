import * as THREE from 'three';
import { defineQuery, type IWorld } from 'bitecs';
import { Health, MineableOre, Position, Renderable } from '@ecs/components';
import type { GameDataRegistry } from '@data/DataLoader';

const oreRenderQuery = defineQuery([Position, MineableOre, Health, Renderable]);

export class OreFieldRenderer {
  public readonly group = new THREE.Group();
  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly crystalMesh: THREE.InstancedMesh;
  private readonly maxInstances: number;
  private readonly dummy = new THREE.Object3D();
  private readonly color = new THREE.Color();
  private readonly glowColor = new THREE.Color();
  private readonly flashColor = new THREE.Color('#ffffff');
  private readonly entityIdsByInstance: number[] = [];
  private readonly hitTimers = new Map<number, number>();
  private currentDetail = 1;

  constructor(scene: THREE.Scene, maxInstances = 64) {
    this.maxInstances = maxInstances;

    const geo = new THREE.DodecahedronGeometry(0.58, this.currentDetail);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.52,
      metalness: 0.34,
      flatShading: true,
    });

    this.instancedMesh = new THREE.InstancedMesh(geo, mat, this.maxInstances);
    this.instancedMesh.castShadow = true;
    this.instancedMesh.receiveShadow = true;
    this.instancedMesh.frustumCulled = false;
    this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedMesh.setColorAt(0, this.color);
    this.instancedMesh.count = 0;

    // Embedded crystal/gem spikes for high-tier glowing ores (1 extra draw call)
    const crystalGeo = new THREE.OctahedronGeometry(0.32, 0);
    const crystalMat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      toneMapped: false,
    });
    this.crystalMesh = new THREE.InstancedMesh(crystalGeo, crystalMat, this.maxInstances);
    this.crystalMesh.frustumCulled = false;
    this.crystalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.crystalMesh.setColorAt(0, this.glowColor);
    this.crystalMesh.count = 0;

    this.group.add(this.instancedMesh, this.crystalMesh);
    scene.add(this.group);
  }

  triggerHitReaction(entityId: number, _isCrit = false): void {
    this.hitTimers.set(entityId, 0.18);
  }

  setLodDetail(detail: number): void {
    if (detail === this.currentDetail) return;
    this.currentDetail = detail;
    const oldGeo = this.instancedMesh.geometry;
    this.instancedMesh.geometry = new THREE.DodecahedronGeometry(0.58, detail);
    oldGeo.dispose();
  }

  getInstancedMesh(): THREE.InstancedMesh {
    return this.instancedMesh;
  }

  getEntityIdForInstance(instanceId: number): number | undefined {
    return this.entityIdsByInstance[instanceId];
  }

  syncFromECS(world: IWorld, data: GameDataRegistry, dt = 0.016): number {
    const entities = oreRenderQuery(world);
    const count = Math.min(entities.length, this.maxInstances);
    this.entityIdsByInstance.length = 0;

    let visibleCount = 0;
    let crystalCount = 0;

    for (let i = 0; i < count; i++) {
      const eid = entities[i];
      if (Renderable.visible[eid] === 0 || MineableOre.depleted[eid] === 1) {
        this.hitTimers.delete(eid);
        continue;
      }

      let hitRatio = 0;
      const timer = this.hitTimers.get(eid);
      if (timer !== undefined) {
        const next = timer - dt;
        if (next <= 0) {
          this.hitTimers.delete(eid);
        } else {
          this.hitTimers.set(eid, next);
          hitRatio = next / 0.18;
        }
      }

      const x = Position.x[eid];
      const y = Position.y[eid];
      const z = Position.z[eid];
      const baseScale = Renderable.scale[eid];
      const hpRatio = Math.max(0.25, Health.current[eid] / Math.max(1, Health.max[eid]));
      const punch = Math.sin(hitRatio * Math.PI) * 0.16;
      const scale = baseScale * (0.65 + 0.35 * hpRatio) * (1 + punch);
      const jolt = hitRatio * 0.06;

      const px = x + (jolt > 0 ? Math.sin(hitRatio * 40) * jolt : 0);
      const py = y + (jolt > 0 ? Math.cos(hitRatio * 34) * jolt : 0);

      this.dummy.position.set(px, py, z);
      this.dummy.rotation.set(
        (eid * 0.7) % Math.PI,
        Math.atan2(x, z),
        (eid * 1.1) % Math.PI,
      );
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();

      this.instancedMesh.setMatrixAt(visibleCount, this.dummy.matrix);

      const oreDef = data.getOreByIndex(MineableOre.oreTypeIndex[eid]);
      this.color.set(oreDef.color);
      if (hitRatio > 0) {
        this.color.lerp(this.flashColor, hitRatio * 0.8);
      }
      this.instancedMesh.setColorAt(visibleCount, this.color);

      // Render glowing crystal core for emissive/high-tier gems (Ruby, Diamond, Obsidian, Void Crystal)
      if (oreDef.emissiveIntensity > 0) {
        const len = Math.hypot(x, z) || 1;
        this.dummy.position.set(
          px - (x / len) * 0.28 * scale,
          py + 0.12 * scale,
          z - (z / len) * 0.28 * scale,
        );
        this.dummy.scale.set(scale * 0.72, scale * 1.25, scale * 0.72);
        this.dummy.updateMatrix();
        this.crystalMesh.setMatrixAt(crystalCount, this.dummy.matrix);

        this.glowColor.set(oreDef.emissiveColor ?? oreDef.color);
        this.glowColor.multiplyScalar(1.0 + oreDef.emissiveIntensity * 1.25);
        this.crystalMesh.setColorAt(crystalCount, this.glowColor);
        crystalCount++;
      }

      this.entityIdsByInstance[visibleCount] = eid;
      visibleCount++;
    }

    this.instancedMesh.count = visibleCount;
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }
    this.instancedMesh.computeBoundingSphere();

    this.crystalMesh.count = crystalCount;
    this.crystalMesh.instanceMatrix.needsUpdate = true;
    if (this.crystalMesh.instanceColor) {
      this.crystalMesh.instanceColor.needsUpdate = true;
    }

    return visibleCount;
  }

  dispose(): void {
    this.hitTimers.clear();
    this.instancedMesh.geometry.dispose();
    (this.instancedMesh.material as THREE.Material).dispose();
    this.crystalMesh.geometry.dispose();
    (this.crystalMesh.material as THREE.Material).dispose();
  }
}
