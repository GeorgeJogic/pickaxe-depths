import * as THREE from 'three';

interface OreChunk {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rot: THREE.Euler;
  rotVel: THREE.Vector3;
  color: THREE.Color;
  age: number;
  scale: number;
}

export class ChunkPhysicsRenderer {
  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly chunks: OreChunk[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly playerMagnetPos = new THREE.Vector3(0, 0.8, 1.4);
  private readonly maxChunks: number;

  constructor(scene: THREE.Scene, maxChunks = 96) {
    this.maxChunks = maxChunks;

    const geo = new THREE.OctahedronGeometry(0.16, 0);
    const mat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.45,
      metalness: 0.35,
      flatShading: true,
    });

    this.instancedMesh = new THREE.InstancedMesh(geo, mat, maxChunks);
    this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedMesh.count = 0;
    scene.add(this.instancedMesh);

    for (let i = 0; i < maxChunks; i++) {
      this.chunks.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        color: new THREE.Color(),
        age: 0,
        scale: 1,
      });
    }
  }

  setPlayerPosition(pos: THREE.Vector3): void {
    this.playerMagnetPos.set(pos.x, pos.y - 0.35, pos.z);
  }

  spawnBurst(x: number, y: number, z: number, hexColor: string, count = 7): void {
    let spawned = 0;
    for (let i = 0; i < this.maxChunks && spawned < count; i++) {
      const c = this.chunks[i];
      if (!c.active) {
        c.active = true;
        c.age = 0;
        c.pos.set(
          x + (Math.random() - 0.5) * 0.4,
          y + (Math.random() - 0.5) * 0.4,
          z + (Math.random() - 0.5) * 0.4,
        );
        c.vel.set(
          (Math.random() - 0.5) * 3.2,
          1.5 + Math.random() * 2.5,
          (Math.random() - 0.5) * 3.2 + 1.2,
        );
        c.rot.set(Math.random() * Math.PI, Math.random() * Math.PI, 0);
        c.rotVel.set(Math.random() * 8, Math.random() * 8, Math.random() * 8);
        c.color.set(hexColor);
        c.scale = 0.65 + Math.random() * 0.7;
        spawned++;
      }
    }
  }

  update(dt: number): void {
    let visibleCount = 0;
    const gravity = -11.5;
    const floorY = -0.95;

    for (let i = 0; i < this.maxChunks; i++) {
      const c = this.chunks[i];
      if (!c.active) continue;

      c.age += dt;
      if (c.age < 0.45) {
        // Gravity + bounce off platform
        c.vel.y += gravity * dt;
        c.pos.addScaledVector(c.vel, dt);
        if (c.pos.y < floorY) {
          c.pos.y = floorY;
          c.vel.y *= -0.42;
          c.vel.x *= 0.75;
          c.vel.z *= 0.75;
        }
      } else {
        // Magnet pull toward player
        const toPlayer = this.playerMagnetPos.clone().sub(c.pos);
        const dist = toPlayer.length();
        if (dist < 0.45 || c.age > 1.6) {
          c.active = false;
          continue;
        }
        toPlayer.normalize();
        c.pos.addScaledVector(toPlayer, 11.5 * dt);
      }

      c.rot.x += c.rotVel.x * dt;
      c.rot.y += c.rotVel.y * dt;

      this.dummy.position.copy(c.pos);
      this.dummy.rotation.copy(c.rot);
      this.dummy.scale.setScalar(c.scale);
      this.dummy.updateMatrix();

      this.instancedMesh.setMatrixAt(visibleCount, this.dummy.matrix);
      this.instancedMesh.setColorAt(visibleCount, c.color);
      visibleCount++;
    }

    this.instancedMesh.count = visibleCount;
    this.instancedMesh.instanceMatrix.needsUpdate = true;
    if (this.instancedMesh.instanceColor) {
      this.instancedMesh.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.instancedMesh.geometry.dispose();
    (this.instancedMesh.material as THREE.Material).dispose();
  }
}
