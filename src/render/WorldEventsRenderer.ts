import * as THREE from 'three';
import {
  FOREMAN_POSITION,
  LEVER_POSITION,
  type WorldEventsSystem,
} from '@gameplay/WorldEventsSystem';

export type InteractableKind = 'chest' | 'lever' | 'boulder' | 'golem' | 'foreman';

export interface InteractableHit {
  readonly kind: InteractableKind;
  readonly id?: number;
  readonly distance: number;
  readonly label: string;
}

export class WorldEventsRenderer {
  public readonly group = new THREE.Group();
  private readonly interactiveRoots: THREE.Object3D[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];

  // Chest
  private readonly chestGroup = new THREE.Group();
  private readonly chestLidPivot = new THREE.Group();
  private readonly chestLight: THREE.PointLight;

  // Overcharge Lever
  private readonly leverGroup = new THREE.Group();
  private readonly leverArmPivot = new THREE.Group();
  private readonly leverLedMat: THREE.MeshStandardMaterial;

  // Cave-in Boulders
  private readonly boulderMeshes: THREE.Mesh[] = [];
  private readonly boulderMats: THREE.MeshStandardMaterial[] = [];

  // Rock Golem
  private readonly golemGroup = new THREE.Group();
  private readonly golemMat: THREE.MeshStandardMaterial;
  private readonly golemLeftArm = new THREE.Group();
  private readonly golemRightArm = new THREE.Group();

  // Foreman NPC
  private readonly foremanGroup = new THREE.Group();
  private readonly foremanBody = new THREE.Group();

  constructor(scene: THREE.Scene) {
    // 1. Treasure Chest
    const woodMat = new THREE.MeshStandardMaterial({ color: '#78441e', roughness: 0.7 });
    const goldMat = new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      metalness: 0.8,
      roughness: 0.25,
      emissive: '#b45309',
      emissiveIntensity: 0.35,
    });
    const baseGeo = new THREE.BoxGeometry(0.62, 0.32, 0.44);
    const lidGeo = new THREE.BoxGeometry(0.64, 0.16, 0.46);
    const bandGeo = new THREE.BoxGeometry(0.66, 0.36, 0.08);
    this.disposables.push(woodMat, goldMat, baseGeo, lidGeo, bandGeo);

    const chestBase = new THREE.Mesh(baseGeo, woodMat);
    chestBase.position.y = 0.16;
    chestBase.castShadow = true;
    chestBase.userData.interactable = { kind: 'chest', label: 'Treasure Chest' };

    const band = new THREE.Mesh(bandGeo, goldMat);
    band.position.y = 0.18;
    band.userData.interactable = { kind: 'chest', label: 'Treasure Chest' };

    this.chestLidPivot.position.set(0, 0.32, -0.22);
    const chestLid = new THREE.Mesh(lidGeo, goldMat);
    chestLid.position.set(0, 0.08, 0.22);
    chestLid.userData.interactable = { kind: 'chest', label: 'Treasure Chest' };
    this.chestLidPivot.add(chestLid);

    this.chestLight = new THREE.PointLight('#fbbf24', 3.5, 5.5);
    this.chestLight.position.set(0, 0.65, 0);

    this.chestGroup.add(chestBase, band, this.chestLidPivot, this.chestLight);
    this.chestGroup.visible = false;
    this.group.add(this.chestGroup);
    this.interactiveRoots.push(this.chestGroup);

    // 2. Overcharge Lever Console
    const consoleGeo = new THREE.BoxGeometry(0.46, 0.82, 0.46);
    const consoleMat = new THREE.MeshStandardMaterial({
      color: '#334155',
      metalness: 0.7,
      roughness: 0.4,
    });
    const armGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.52, 8);
    const gripGeo = new THREE.SphereGeometry(0.075, 10, 10);
    const ledGeo = new THREE.SphereGeometry(0.07, 10, 10);
    this.leverLedMat = new THREE.MeshStandardMaterial({
      color: '#10b981',
      emissive: '#10b981',
      emissiveIntensity: 2.0,
    });
    this.disposables.push(consoleGeo, consoleMat, armGeo, gripGeo, ledGeo, this.leverLedMat);

    const consoleMesh = new THREE.Mesh(consoleGeo, consoleMat);
    consoleMesh.position.y = 0.41;
    consoleMesh.castShadow = true;
    consoleMesh.userData.interactable = { kind: 'lever', label: 'Overcharge Lever' };

    const ledMesh = new THREE.Mesh(ledGeo, this.leverLedMat);
    ledMesh.position.set(0, 0.86, 0.12);
    ledMesh.userData.interactable = { kind: 'lever', label: 'Overcharge Lever' };

    this.leverArmPivot.position.set(0, 0.82, 0);
    const armMesh = new THREE.Mesh(armGeo, consoleMat);
    armMesh.position.set(0, 0.24, 0);
    armMesh.userData.interactable = { kind: 'lever', label: 'Overcharge Lever' };
    const gripMesh = new THREE.Mesh(gripGeo, goldMat);
    gripMesh.position.set(0, 0.5, 0);
    gripMesh.userData.interactable = { kind: 'lever', label: 'Overcharge Lever' };
    this.leverArmPivot.add(armMesh, gripMesh);

    this.leverGroup.add(consoleMesh, ledMesh, this.leverArmPivot);
    this.leverGroup.position.set(LEVER_POSITION.x, LEVER_POSITION.y, LEVER_POSITION.z);
    this.leverGroup.lookAt(0, LEVER_POSITION.y, 0);
    this.group.add(this.leverGroup);
    this.interactiveRoots.push(this.leverGroup);

    // 3. Cave-In Hazard Boulders (pool of 4)
    const boulderGeo = new THREE.DodecahedronGeometry(0.42, 0);
    this.disposables.push(boulderGeo);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#57534e',
        roughness: 0.9,
        flatShading: true,
        emissive: '#7c2d12',
        emissiveIntensity: 0.25,
      });
      this.boulderMats.push(mat);
      this.disposables.push(mat);

      const mesh = new THREE.Mesh(boulderGeo, mat);
      mesh.castShadow = true;
      mesh.visible = false;
      this.boulderMeshes.push(mesh);
      this.group.add(mesh);
      this.interactiveRoots.push(mesh);
    }

    // 4. Rock Golem Enemy
    this.golemMat = new THREE.MeshStandardMaterial({
      color: '#475569',
      roughness: 0.85,
      metalness: 0.2,
      flatShading: true,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#ff2222',
      emissiveIntensity: 2.8,
    });
    const torsoGeo = new THREE.DodecahedronGeometry(0.48, 0);
    const headGeo = new THREE.BoxGeometry(0.38, 0.32, 0.34);
    const armGeoGolem = new THREE.BoxGeometry(0.22, 0.56, 0.22);
    const eyeGeo = new THREE.SphereGeometry(0.05, 8, 8);
    this.disposables.push(this.golemMat, eyeMat, torsoGeo, headGeo, armGeoGolem, eyeGeo);

    const torso = new THREE.Mesh(torsoGeo, this.golemMat);
    torso.position.y = 0.65;
    torso.castShadow = true;
    torso.userData.interactable = { kind: 'golem', label: 'Rock Golem' };

    const head = new THREE.Mesh(headGeo, this.golemMat);
    head.position.set(0, 1.18, 0.06);
    head.userData.interactable = { kind: 'golem', label: 'Rock Golem' };

    const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
    leftEye.position.set(-0.09, 1.2, 0.23);
    const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
    rightEye.position.set(0.09, 1.2, 0.23);

    this.golemLeftArm.position.set(-0.56, 0.82, 0);
    const leftArmMesh = new THREE.Mesh(armGeoGolem, this.golemMat);
    leftArmMesh.position.y = -0.22;
    leftArmMesh.userData.interactable = { kind: 'golem', label: 'Rock Golem' };
    this.golemLeftArm.add(leftArmMesh);

    this.golemRightArm.position.set(0.56, 0.82, 0);
    const rightArmMesh = new THREE.Mesh(armGeoGolem, this.golemMat);
    rightArmMesh.position.y = -0.22;
    rightArmMesh.userData.interactable = { kind: 'golem', label: 'Rock Golem' };
    this.golemRightArm.add(rightArmMesh);

    this.golemGroup.add(torso, head, leftEye, rightEye, this.golemLeftArm, this.golemRightArm);
    this.golemGroup.visible = false;
    this.group.add(this.golemGroup);
    this.interactiveRoots.push(this.golemGroup);

    // 5. Friendly NPC Foreman
    const vestMat = new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.7 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.85 });
    const skinMat = new THREE.MeshStandardMaterial({ color: '#e2a980', roughness: 0.7 });
    const hatMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.35 });
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      emissive: '#fef08a',
      emissiveIntensity: 2.2,
    });
    const fLegsGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.55, 8);
    const fTorsoGeo = new THREE.CylinderGeometry(0.2, 0.18, 0.56, 8);
    const fHeadGeo = new THREE.SphereGeometry(0.16, 10, 10);
    const fHatGeo = new THREE.CylinderGeometry(0.17, 0.21, 0.14, 10);
    const fLampGeo = new THREE.BoxGeometry(0.08, 0.06, 0.06);
    this.disposables.push(
      vestMat,
      pantsMat,
      skinMat,
      hatMat,
      lampMat,
      fLegsGeo,
      fTorsoGeo,
      fHeadGeo,
      fHatGeo,
      fLampGeo,
    );

    const fLegs = new THREE.Mesh(fLegsGeo, pantsMat);
    fLegs.position.y = 0.275;
    fLegs.userData.interactable = { kind: 'foreman', label: 'Mine Foreman' };

    const fTorso = new THREE.Mesh(fTorsoGeo, vestMat);
    fTorso.position.y = 0.83;
    fTorso.castShadow = true;
    fTorso.userData.interactable = { kind: 'foreman', label: 'Mine Foreman' };

    const fHead = new THREE.Mesh(fHeadGeo, skinMat);
    fHead.position.y = 1.26;
    fHead.userData.interactable = { kind: 'foreman', label: 'Mine Foreman' };

    const fHat = new THREE.Mesh(fHatGeo, hatMat);
    fHat.position.y = 1.38;
    fHat.userData.interactable = { kind: 'foreman', label: 'Mine Foreman' };

    const fLamp = new THREE.Mesh(fLampGeo, lampMat);
    fLamp.position.set(0, 1.38, 0.18);
    fLamp.userData.interactable = { kind: 'foreman', label: 'Mine Foreman' };

    this.foremanBody.add(fLegs, fTorso, fHead, fHat, fLamp);
    this.foremanGroup.add(this.foremanBody);
    this.foremanGroup.position.set(FOREMAN_POSITION.x, FOREMAN_POSITION.y, FOREMAN_POSITION.z);
    this.group.add(this.foremanGroup);
    this.interactiveRoots.push(this.foremanGroup);

    scene.add(this.group);
  }

  raycast(raycaster: THREE.Raycaster): InteractableHit | null {
    const hits = raycaster.intersectObjects(this.interactiveRoots, true);
    for (const hit of hits) {
      if (!hit.object.visible) continue;
      let obj: THREE.Object3D | null = hit.object;
      while (obj && !obj.visible) obj = obj.parent;
      // Ensure parent group is visible
      let ancestor: THREE.Object3D | null = hit.object;
      let allVisible = true;
      while (ancestor) {
        if (!ancestor.visible) {
          allVisible = false;
          break;
        }
        ancestor = ancestor.parent;
      }
      if (!allVisible) continue;

      const meta = hit.object.userData.interactable as
        | { kind: InteractableKind; id?: number; label: string }
        | undefined;
      if (meta) {
        return {
          kind: meta.kind,
          id: meta.id,
          distance: hit.distance,
          label: meta.label,
        };
      }
    }
    return null;
  }

  sync(
    worldEvents: WorldEventsSystem,
    playerPos: THREE.Vector3,
    elapsedSeconds: number,
  ): void {
    // 1. Chest
    const chest = worldEvents.getActiveChest();
    if (chest) {
      this.chestGroup.visible = true;
      const bob = chest.opened ? 0 : Math.sin(elapsedSeconds * 3.2) * 0.04;
      this.chestGroup.position.set(chest.x, chest.y + bob, chest.z);
      this.chestGroup.rotation.y = elapsedSeconds * 0.5;
      this.chestLidPivot.rotation.x = chest.opened ? -Math.PI * 0.55 : 0;
      this.chestLight.intensity = chest.opened ? 6.0 : 3.0 + Math.sin(elapsedSeconds * 5) * 0.8;
    } else {
      this.chestGroup.visible = false;
    }

    // 2. Lever
    const pull = worldEvents.getLeverPullAnim();
    const isOverdrive = worldEvents.getOverdriveRemaining() > 0;
    const isReady = worldEvents.isLeverReady();
    this.leverArmPivot.rotation.x = -0.35 + (isOverdrive || pull > 0 ? 0.95 : 0);
    if (isOverdrive) {
      this.leverLedMat.color.set('#22d3ee');
      this.leverLedMat.emissive.set('#22d3ee');
    } else if (isReady) {
      this.leverLedMat.color.set('#10b981');
      this.leverLedMat.emissive.set('#10b981');
    } else {
      this.leverLedMat.color.set('#ef4444');
      this.leverLedMat.emissive.set('#ef4444');
    }

    // 3. Cave-in Boulders
    const boulders = worldEvents.getBoulders();
    for (let i = 0; i < this.boulderMeshes.length; i++) {
      const mesh = this.boulderMeshes[i];
      const mat = this.boulderMats[i];
      if (i < boulders.length) {
        const b = boulders[i];
        mesh.visible = true;
        mesh.position.set(b.x, b.y, b.z);
        mesh.rotation.set(b.id * 0.6, b.id * 1.1, 0);
        mesh.userData.interactable = {
          kind: 'boulder',
          id: b.id,
          label: `Hazard Boulder (${b.hp}/${b.maxHp} HP)`,
        };
        mat.emissiveIntensity = 0.25 + b.hitFlash * 1.8;
        mat.emissive.set(b.hitFlash > 0.1 ? '#fde047' : '#7c2d12');
      } else {
        mesh.visible = false;
      }
    }

    // 4. Rock Golem
    const golem = worldEvents.getActiveGolem();
    if (golem) {
      this.golemGroup.visible = true;
      const stompY = Math.abs(Math.sin(elapsedSeconds * 5.2)) * 0.08;
      const knock = golem.knockbackTimer * 0.12;
      this.golemGroup.position.set(golem.x, golem.y + stompY + knock * 0.3, golem.z);
      this.golemGroup.lookAt(golem.targetX, golem.y, golem.targetZ);
      this.golemLeftArm.rotation.x = Math.sin(elapsedSeconds * 5.2) * 0.45;
      this.golemRightArm.rotation.x = -Math.sin(elapsedSeconds * 5.2) * 0.45;
      this.golemMat.emissive.set('#ffffff');
      this.golemMat.emissiveIntensity = golem.hitFlash * 0.85;
    } else {
      this.golemGroup.visible = false;
    }

    // 5. Foreman NPC
    this.foremanBody.position.y = Math.sin(elapsedSeconds * 2.1) * 0.02;
    this.foremanGroup.lookAt(playerPos.x, FOREMAN_POSITION.y, playerPos.z);
  }

  dispose(): void {
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
