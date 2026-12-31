import * as THREE from 'three';
import type { PickaxeDef } from '@data/schemas';

export class PickaxeModel {
  public readonly root = new THREE.Group();
  private readonly headMaterial: THREE.MeshStandardMaterial;
  private readonly disposables: Array<{ dispose: () => void }> = [];

  private swingProgress = 0;
  private isSwinging = false;
  private recoilTimer = 0;
  private recoilStrength = 1;

  constructor(initialPickaxe: PickaxeDef) {
    const handleGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.85, 8);
    const handleMat = new THREE.MeshStandardMaterial({
      color: '#6b4423',
      roughness: 0.85,
      metalness: 0.05,
    });
    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.position.set(0, 0, 0);
    this.root.add(handle);

    const collarGeo = new THREE.BoxGeometry(0.11, 0.12, 0.11);
    const collarMat = new THREE.MeshStandardMaterial({
      color: '#3a3f4b',
      roughness: 0.5,
      metalness: 0.75,
    });
    const collar = new THREE.Mesh(collarGeo, collarMat);
    collar.position.set(0, 0.38, 0);
    this.root.add(collar);

    this.headMaterial = new THREE.MeshStandardMaterial({
      color: initialPickaxe.color,
      roughness: 0.35,
      metalness: initialPickaxe.tier >= 3 ? 0.82 : 0.18,
    });

    const bladeLeftGeo = new THREE.ConeGeometry(0.065, 0.36, 5);
    const bladeLeft = new THREE.Mesh(bladeLeftGeo, this.headMaterial);
    bladeLeft.rotation.z = Math.PI * 0.58;
    bladeLeft.position.set(-0.2, 0.35, 0);
    this.root.add(bladeLeft);

    const bladeRightGeo = new THREE.ConeGeometry(0.065, 0.36, 5);
    const bladeRight = new THREE.Mesh(bladeRightGeo, this.headMaterial);
    bladeRight.rotation.z = -Math.PI * 0.58;
    bladeRight.position.set(0.2, 0.35, 0);
    this.root.add(bladeRight);

    this.disposables.push(handleGeo, handleMat, collarGeo, collarMat, this.headMaterial, bladeLeftGeo, bladeRightGeo);

    // First-person resting pose relative to camera
    this.root.position.set(0.52, -0.46, -0.82);
    this.root.rotation.set(0.25, -0.45, 0.18);
  }

  setPickaxe(def: PickaxeDef): void {
    this.headMaterial.color.set(def.color);
    this.headMaterial.metalness = def.tier >= 3 ? 0.85 : 0.18;
    this.headMaterial.roughness = def.tier >= 7 ? 0.15 : 0.35;
    this.headMaterial.needsUpdate = true;
  }

  triggerSwing(): void {
    this.isSwinging = true;
    this.swingProgress = 0;
  }

  triggerRecoil(isCrit: boolean): void {
    this.recoilTimer = 1.0;
    this.recoilStrength = isCrit ? 1.55 : 1.0;
  }

  update(dt: number, elapsedSeconds: number): void {
    const bobY = Math.sin(elapsedSeconds * 2.4) * 0.014;
    const bobX = Math.cos(elapsedSeconds * 1.2) * 0.008;

    let swingRotX = 0;
    let swingPosZ = 0;

    if (this.isSwinging) {
      this.swingProgress += dt * 6.5;
      if (this.swingProgress >= 1) {
        this.isSwinging = false;
        this.swingProgress = 0;
      } else {
        const arc = Math.sin(this.swingProgress * Math.PI);
        swingRotX = -arc * 1.15;
        swingPosZ = -arc * 0.22;
      }
    }

    let recoilRotX = 0;
    let recoilPosZ = 0;
    let recoilPosY = 0;
    if (this.recoilTimer > 0) {
      this.recoilTimer = Math.max(0, this.recoilTimer - dt * 8.5);
      const bounce = Math.sin(this.recoilTimer * Math.PI);
      recoilRotX = bounce * 0.32 * this.recoilStrength;
      recoilPosZ = bounce * 0.11 * this.recoilStrength;
      recoilPosY = bounce * 0.04 * this.recoilStrength;
    }

    this.root.position.set(0.52 + bobX, -0.46 + bobY + recoilPosY, -0.82 + swingPosZ + recoilPosZ);
    this.root.rotation.set(0.25 + swingRotX + recoilRotX, -0.45, 0.18);
  }

  dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
