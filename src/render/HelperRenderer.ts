import * as THREE from 'three';
import { defineQuery, hasComponent, type IWorld } from 'bitecs';
import { CartPath, Drone, Miner, Position, Renderable } from '@ecs/components';
import { HELPER_KIND_INDEX } from '@ai/HelperSpawner';
import { DRONE_STATE } from '@ai/HelperAISystem';

const helperRenderQuery = defineQuery([Miner, Position, Renderable]);

export class HelperRenderer {
  public readonly group = new THREE.Group();
  private readonly meshes = new Map<number, THREE.Group>();
  private readonly beams = new Map<number, THREE.Line>();
  private readonly railMesh: THREE.Mesh;
  private readonly beamMat: THREE.LineBasicMaterial;
  private readonly sharedGeos: THREE.BufferGeometry[] = [];
  private readonly sharedMats: THREE.Material[] = [];

  private readonly drillBodyGeo: THREE.CylinderGeometry;
  private readonly drillBitGeo: THREE.ConeGeometry;
  private readonly cartBoxGeo: THREE.BoxGeometry;
  private readonly droneCoreGeo: THREE.OctahedronGeometry;
  private readonly droneRingGeo: THREE.TorusGeometry;

  private readonly metalMat: THREE.MeshStandardMaterial;
  private readonly drillAccentMat: THREE.MeshStandardMaterial;
  private readonly cartMat: THREE.MeshStandardMaterial;
  private readonly droneMat: THREE.MeshStandardMaterial;
  private readonly glowCyanMat: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene) {
    // Circular minecart rail around the wooden platform
    const railGeo = new THREE.TorusGeometry(3.05, 0.045, 8, 48);
    const railMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.4,
      metalness: 0.85,
    });
    this.railMesh = new THREE.Mesh(railGeo, railMat);
    this.railMesh.rotation.x = Math.PI * 0.5;
    this.railMesh.position.y = -1.01;
    this.railMesh.visible = false;
    this.group.add(this.railMesh);

    this.drillBodyGeo = new THREE.CylinderGeometry(0.16, 0.22, 0.48, 8);
    this.drillBitGeo = new THREE.ConeGeometry(0.15, 0.42, 6);
    this.cartBoxGeo = new THREE.BoxGeometry(0.55, 0.34, 0.72);
    this.droneCoreGeo = new THREE.OctahedronGeometry(0.24, 0);
    this.droneRingGeo = new THREE.TorusGeometry(0.34, 0.04, 6, 16);

    this.metalMat = new THREE.MeshStandardMaterial({
      color: '#94a3b8',
      roughness: 0.35,
      metalness: 0.85,
    });
    this.drillAccentMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.45,
      metalness: 0.5,
    });
    this.cartMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.5,
      metalness: 0.75,
    });
    this.droneMat = new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      roughness: 0.25,
      metalness: 0.8,
    });
    this.glowCyanMat = new THREE.MeshStandardMaterial({
      color: '#38bdf8',
      emissive: '#0ea5e9',
      emissiveIntensity: 1.8,
      roughness: 0.2,
    });
    this.beamMat = new THREE.LineBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.85,
    });

    this.sharedGeos.push(
      railGeo,
      this.drillBodyGeo,
      this.drillBitGeo,
      this.cartBoxGeo,
      this.droneCoreGeo,
      this.droneRingGeo,
    );
    this.sharedMats.push(
      railMat,
      this.metalMat,
      this.drillAccentMat,
      this.cartMat,
      this.droneMat,
      this.glowCyanMat,
      this.beamMat,
    );

    scene.add(this.group);
  }

  setOverdrive(active: boolean): void {
    this.glowCyanMat.emissiveIntensity = active ? 3.6 : 1.8;
    this.beamMat.color.set(active ? '#67e8f9' : '#38bdf8');
  }

  private createHelperMesh(kindIdx: number): THREE.Group {
    const g = new THREE.Group();

    if (kindIdx === HELPER_KIND_INDEX.drill) {
      const body = new THREE.Mesh(this.drillBodyGeo, this.drillAccentMat);
      body.rotation.x = Math.PI * 0.5;
      const bit = new THREE.Mesh(this.drillBitGeo, this.metalMat);
      bit.rotation.x = Math.PI * 0.5;
      bit.position.z = 0.42;
      bit.name = 'spinBit';
      g.add(body, bit);
    } else if (kindIdx === HELPER_KIND_INDEX.cart) {
      const box = new THREE.Mesh(this.cartBoxGeo, this.cartMat);
      box.position.y = 0.14;
      g.add(box);
    } else {
      const core = new THREE.Mesh(this.droneCoreGeo, this.droneMat);
      const ring = new THREE.Mesh(this.droneRingGeo, this.glowCyanMat);
      ring.rotation.x = Math.PI * 0.5;
      g.add(core, ring);
    }

    return g;
  }

  private getOrCreateBeam(eid: number): THREE.Line {
    let beam = this.beams.get(eid);
    if (!beam) {
      const geo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      beam = new THREE.Line(geo, this.beamMat);
      this.beams.set(eid, beam);
      this.group.add(beam);
    }
    return beam;
  }

  syncFromECS(world: IWorld, elapsedSeconds: number): void {
    const entities = helperRenderQuery(world);
    const activeIds = new Set<number>();
    let hasCarts = false;

    for (let i = 0; i < entities.length; i++) {
      const eid = entities[i];
      activeIds.add(eid);

      const kindIdx = Miner.helperTypeIndex[eid];
      if (kindIdx === HELPER_KIND_INDEX.cart) hasCarts = true;

      let mesh = this.meshes.get(eid);
      if (!mesh) {
        mesh = this.createHelperMesh(kindIdx);
        this.meshes.set(eid, mesh);
        this.group.add(mesh);
      }

      const px = Position.x[eid];
      const py = Position.y[eid];
      const pz = Position.z[eid];
      const target = Miner.targetEntity[eid];
      const hasTarget = target !== 0 && hasComponent(world, Position, target);

      if (kindIdx === HELPER_KIND_INDEX.drill) {
        mesh.position.set(px, py, pz);
        if (hasTarget) {
          mesh.lookAt(Position.x[target], Position.y[target], Position.z[target]);
          const bit = mesh.getObjectByName('spinBit');
          if (bit) bit.rotation.y = elapsedSeconds * 16;
        }
        this.updateBeam(eid, px, py, pz, hasTarget ? target : 0, world, hasTarget);
      } else if (kindIdx === HELPER_KIND_INDEX.cart) {
        mesh.position.set(px, py, pz);
        const angle = CartPath.progress[eid] * Math.PI * 2;
        mesh.rotation.y = -angle;
        this.updateBeam(eid, px, py + 0.2, pz, hasTarget ? target : 0, world, hasTarget);
      } else {
        const hoverY = Math.sin(Drone.hoverPhase[eid]) * 0.12;
        mesh.position.set(px, py + hoverY, pz);
        mesh.rotation.y = elapsedSeconds * 2.2;
        const mining = hasTarget && Drone.state[eid] === DRONE_STATE.MINE;
        this.updateBeam(eid, px, py + hoverY, pz, target, world, mining);
      }
    }

    this.railMesh.visible = hasCarts;

    // Clean up removed helpers
    for (const [eid, mesh] of this.meshes) {
      if (!activeIds.has(eid)) {
        this.group.remove(mesh);
        this.meshes.delete(eid);
        const beam = this.beams.get(eid);
        if (beam) {
          beam.geometry.dispose();
          this.group.remove(beam);
          this.beams.delete(eid);
        }
      }
    }
  }

  private updateBeam(
    eid: number,
    sx: number,
    sy: number,
    sz: number,
    targetEid: number,
    world: IWorld,
    visible: boolean,
  ): void {
    if (!visible || targetEid === 0 || !hasComponent(world, Position, targetEid)) {
      const existing = this.beams.get(eid);
      if (existing) existing.visible = false;
      return;
    }

    const beam = this.getOrCreateBeam(eid);
    beam.visible = true;
    const posAttr = beam.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.setXYZ(0, sx, sy, sz);
    posAttr.setXYZ(1, Position.x[targetEid], Position.y[targetEid], Position.z[targetEid]);
    posAttr.needsUpdate = true;
  }

  dispose(): void {
    for (const beam of this.beams.values()) {
      beam.geometry.dispose();
    }
    this.beams.clear();
    this.meshes.clear();
    for (const geo of this.sharedGeos) geo.dispose();
    for (const mat of this.sharedMats) mat.dispose();
  }
}
