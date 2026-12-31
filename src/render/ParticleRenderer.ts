import * as THREE from 'three';

interface SparkParticle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  age: number;
  lifetime: number;
  size: number;
  ambient: boolean;
}

export class ParticleRenderer {
  private readonly instancedMesh: THREE.InstancedMesh;
  private readonly particles: SparkParticle[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly maxParticles: number;
  private activeBudget: number;

  constructor(scene: THREE.Scene, maxParticles = 240) {
    this.maxParticles = maxParticles;
    this.activeBudget = maxParticles;

    const geo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.9,
    });

    this.instancedMesh = new THREE.InstancedMesh(geo, mat, maxParticles);
    this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.instancedMesh.frustumCulled = false;
    this.instancedMesh.count = 0;
    scene.add(this.instancedMesh);

    for (let i = 0; i < maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color('#ffffff'),
        age: 0,
        lifetime: 0.5,
        size: 1,
        ambient: false,
      });
    }

    for (let i = 0; i < 36; i++) {
      const p = this.particles[i];
      p.active = true;
      p.ambient = true;
      p.age = Math.random() * 6;
      p.lifetime = 6 + Math.random() * 4;
      p.size = 0.45 + Math.random() * 0.45;
      p.color.set('#fde68a');
      this.resetAmbientMote(p);
    }
  }

  setBudget(budget: number): void {
    this.activeBudget = Math.max(36, Math.min(this.maxParticles, budget));
  }

  private resetAmbientMote(p: SparkParticle): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1.2 + Math.random() * 3.8;
    p.pos.set(Math.cos(angle) * radius, -0.5 + Math.random() * 5.2, Math.sin(angle) * radius);
    p.vel.set((Math.random() - 0.5) * 0.15, 0.12 + Math.random() * 0.18, (Math.random() - 0.5) * 0.15);
    p.age = 0;
  }

  spawnSparks(x: number, y: number, z: number, hexColor: string, count = 10, isCrit = false): void {
    let spawned = 0;
    for (let i = 36; i < this.activeBudget && spawned < count; i++) {
      const p = this.particles[i];
      if (!p.active) {
        p.active = true;
        p.ambient = false;
        p.age = 0;
        p.lifetime = isCrit ? 0.55 + Math.random() * 0.25 : 0.3 + Math.random() * 0.2;
        p.size = isCrit ? 1.45 : 0.85 + Math.random() * 0.4;
        p.pos.set(x, y, z);
        const speed = isCrit ? 4.8 : 2.8;
        p.vel.set(
          (Math.random() - 0.5) * speed,
          0.8 + Math.random() * speed * 0.7,
          (Math.random() - 0.5) * speed + 0.8,
        );
        p.color.set(isCrit ? '#fb7185' : hexColor);
        spawned++;
      }
    }
  }

  update(dt: number): void {
    let visible = 0;

    for (let i = 0; i < this.activeBudget; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.lifetime) {
        if (p.ambient) {
          this.resetAmbientMote(p);
        } else {
          p.active = false;
          continue;
        }
      }

      if (!p.ambient) {
        p.vel.y -= 9.5 * dt;
      }
      p.pos.addScaledVector(p.vel, dt);

      const lifeRatio = 1 - p.age / p.lifetime;
      const scale = p.ambient
        ? p.size * Math.sin((p.age / p.lifetime) * Math.PI)
        : p.size * lifeRatio;

      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.age * 4, p.age * 3, 0);
      this.dummy.scale.setScalar(Math.max(0.01, scale));
      this.dummy.updateMatrix();

      this.instancedMesh.setMatrixAt(visible, this.dummy.matrix);
      this.instancedMesh.setColorAt(visible, p.color);
      visible++;
    }

    this.instancedMesh.count = visible;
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
