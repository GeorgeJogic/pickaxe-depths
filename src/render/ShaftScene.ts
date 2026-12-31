import * as THREE from 'three';
import type { LayerDef } from '@data/schemas';
import { createRockTextures, createWoodTextures, type PBRTextureSet } from './ProceduralTextures';

export class ShaftScene {
  public readonly group = new THREE.Group();
  private readonly wallMesh: THREE.Mesh;
  private readonly wallMaterial: THREE.MeshStandardMaterial;
  private readonly depthRingMaterial: THREE.MeshStandardMaterial;
  private readonly ambientLight: THREE.HemisphereLight;
  private readonly headlamp: THREE.SpotLight;
  private readonly headlampTarget = new THREE.Object3D();
  private readonly lanternLights: THREE.PointLight[] = [];
  private readonly disposables: Array<{ dispose: () => void }> = [];
  private wallTextures: PBRTextureSet;

  constructor(scene: THREE.Scene, initialLayer: LayerDef) {
    this.wallTextures = createRockTextures(initialLayer.wallColor, 6, 4, 42);
    this.wallMaterial = new THREE.MeshStandardMaterial({
      map: this.wallTextures.map,
      bumpMap: this.wallTextures.bumpMap,
      bumpScale: 0.28,
      roughnessMap: this.wallTextures.roughnessMap,
      roughness: 0.88,
      metalness: 0.1,
      side: THREE.BackSide,
    });

    const shaftGeo = new THREE.CylinderGeometry(6.0, 6.0, 26, 28, 6, true);
    this.wallMesh = new THREE.Mesh(shaftGeo, this.wallMaterial);
    this.wallMesh.position.y = 2.0;
    this.wallMesh.receiveShadow = true;
    this.group.add(this.wallMesh);
    this.disposables.push(shaftGeo, this.wallMaterial);

    // Subtle atmospheric depth trim rings that shift mood per layer
    const depthRingGeo = new THREE.TorusGeometry(5.88, 0.06, 8, 48);
    this.depthRingMaterial = new THREE.MeshStandardMaterial({
      color: initialLayer.ambientColor,
      emissive: initialLayer.ambientColor,
      emissiveIntensity: 0.85,
      roughness: 0.35,
      metalness: 0.7,
    });
    this.disposables.push(depthRingGeo, this.depthRingMaterial);
    for (const ringY of [-2.4, 5.4, 9.5]) {
      const ring = new THREE.Mesh(depthRingGeo, this.depthRingMaterial);
      ring.rotation.x = Math.PI * 0.5;
      ring.position.y = ringY;
      this.group.add(ring);
    }

    const woodTex = createWoodTextures(3, 3);
    const woodMat = new THREE.MeshStandardMaterial({
      map: woodTex.map,
      bumpMap: woodTex.bumpMap,
      bumpScale: 0.08,
      roughnessMap: woodTex.roughnessMap,
      roughness: 0.82,
      metalness: 0.05,
    });
    this.disposables.push(woodTex, woodMat);

    const platformGeo = new THREE.CylinderGeometry(3.2, 3.0, 0.35, 24);
    const platformMesh = new THREE.Mesh(platformGeo, woodMat);
    platformMesh.position.set(0, -1.2, 0);
    platformMesh.receiveShadow = true;
    platformMesh.castShadow = true;
    this.group.add(platformMesh);
    this.disposables.push(platformGeo);

    const rimGeo = new THREE.TorusGeometry(2.92, 0.045, 8, 36);
    const rimMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.45,
      metalness: 0.75,
    });
    const rimMesh = new THREE.Mesh(rimGeo, rimMat);
    rimMesh.rotation.x = Math.PI * 0.5;
    rimMesh.position.y = -1.0;
    this.group.add(rimMesh);
    this.disposables.push(rimGeo, rimMat);

    const beamGeo = new THREE.BoxGeometry(0.32, 14, 0.32);
    this.disposables.push(beamGeo);
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const beam = new THREE.Mesh(beamGeo, woodMat);
      beam.position.set(Math.cos(angle) * 5.65, 2.0, Math.sin(angle) * 5.65);
      beam.lookAt(0, 2.0, 0);
      beam.castShadow = true;
      beam.receiveShadow = true;
      this.group.add(beam);
    }

    this.ambientLight = new THREE.HemisphereLight(initialLayer.ambientColor, '#16131c', 0.78);
    this.group.add(this.ambientLight);

    this.headlamp = new THREE.SpotLight('#fff4d6', 28, 22, Math.PI * 0.32, 0.55, 1.3);
    this.headlamp.position.set(0, 1.7, 1.8);
    this.headlamp.castShadow = true;
    this.headlamp.shadow.mapSize.set(1024, 1024);
    this.headlamp.shadow.bias = -0.0005;
    this.headlampTarget.position.set(0, 1.2, -5.0);
    this.headlamp.target = this.headlampTarget;
    this.group.add(this.headlamp, this.headlampTarget);

    this.addLantern(-3.6, 2.6, -2.8);
    this.addLantern(3.6, 2.6, -2.8);
    this.addLantern(0, 2.9, 3.8);

    scene.add(this.group);
    this.applyLayerAtmosphere(scene, initialLayer);
  }

  private addLantern(x: number, y: number, z: number): void {
    const lanternGeo = new THREE.CylinderGeometry(0.14, 0.16, 0.36, 8);
    const lanternMat = new THREE.MeshStandardMaterial({
      color: '#ffcf70',
      emissive: '#ff9d2e',
      emissiveIntensity: 2.3,
      roughness: 0.3,
    });
    const mesh = new THREE.Mesh(lanternGeo, lanternMat);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
    this.disposables.push(lanternGeo, lanternMat);

    const light = new THREE.PointLight('#ffb14a', 14, 15, 1.55);
    light.position.set(x, y - 0.1, z);
    this.group.add(light);
    this.lanternLights.push(light);
  }

  updateHeadlamp(cameraPos: THREE.Vector3, forwardDir: THREE.Vector3): void {
    this.headlamp.position.copy(cameraPos);
    this.headlampTarget.position.copy(cameraPos).addScaledVector(forwardDir, 6.0);
    this.headlampTarget.updateMatrixWorld();
  }

  applyLayerAtmosphere(scene: THREE.Scene, layer: LayerDef): void {
    this.wallTextures.dispose();
    this.wallTextures = createRockTextures(layer.wallColor, 6, 4, 42 + layer.depthIndex * 13);
    this.wallMaterial.map = this.wallTextures.map;
    this.wallMaterial.bumpMap = this.wallTextures.bumpMap;
    this.wallMaterial.roughnessMap = this.wallTextures.roughnessMap;
    this.wallMaterial.needsUpdate = true;

    this.depthRingMaterial.color.set(layer.ambientColor);
    this.depthRingMaterial.emissive.set(layer.ambientColor);
    this.depthRingMaterial.emissiveIntensity = 0.65 + layer.depthIndex * 0.22;

    this.ambientLight.color.set(layer.ambientColor);
    scene.background = new THREE.Color(layer.wallColor).multiplyScalar(0.28);
    scene.fog = new THREE.FogExp2(scene.background.getHex(), layer.fogDensity);
  }

  update(elapsedSeconds: number): void {
    for (let i = 0; i < this.lanternLights.length; i++) {
      const flicker =
        Math.sin(elapsedSeconds * 7.5 + i * 2.1) * 0.6 + Math.sin(elapsedSeconds * 13.0) * 0.3;
      this.lanternLights[i].intensity = 13.5 + flicker;
    }
  }

  dispose(): void {
    this.wallTextures.dispose();
    for (const item of this.disposables) {
      item.dispose();
    }
  }
}
