import * as THREE from 'three';
import type { IWorld } from 'bitecs';
import type { GameDataRegistry } from '@data/DataLoader';
import type { GameStateSnapshot } from '@core/GameState';
import { ShaftScene } from './ShaftScene';
import { PickaxeModel } from './PickaxeModel';
import { OreFieldRenderer } from './OreFieldRenderer';
import { CameraController } from './CameraController';
import { ChunkPhysicsRenderer } from './ChunkPhysicsRenderer';
import { HelperRenderer } from './HelperRenderer';
import { ParticleRenderer } from './ParticleRenderer';
import { PostProcessing } from './PostProcessing';
import type { QualityPreset } from './QualityManager';
import { WorldEventsRenderer } from './WorldEventsRenderer';
import type { WorldEventsSystem } from '@gameplay/WorldEventsSystem';

export interface RenderMemoryStats {
  readonly drawCalls: number;
  readonly triangles: number;
  readonly geometries: number;
  readonly textures: number;
}

export class Renderer {
  public readonly webgl: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly shaft: ShaftScene;
  public readonly pickaxe: PickaxeModel;
  public readonly oreField: OreFieldRenderer;
  public readonly cameraController: CameraController;
  public readonly chunks: ChunkPhysicsRenderer;
  public readonly helpers: HelperRenderer;
  public readonly particles: ParticleRenderer;
  public readonly postProcessing: PostProcessing;
  public readonly worldEvents: WorldEventsRenderer;

  private readonly containerEl: HTMLElement;
  private elapsedSeconds = 0;
  private activeLayerId: string;
  private activePickaxeId: string;
  private visibleOreCount = 0;
  private transitionTimer = 0;

  constructor(
    containerEl: HTMLElement,
    data: GameDataRegistry,
    initialState: GameStateSnapshot,
  ) {
    this.containerEl = containerEl;
    this.activeLayerId = initialState.currentLayerId;
    this.activePickaxeId = initialState.equippedPickaxeId;

    this.webgl = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    this.webgl.setSize(containerEl.clientWidth, containerEl.clientHeight);
    this.webgl.shadowMap.enabled = true;
    this.webgl.shadowMap.type = THREE.PCFSoftShadowMap;
    this.webgl.toneMapping = THREE.ACESFilmicToneMapping;
    this.webgl.toneMappingExposure = 1.12;

    this.webgl.domElement.style.display = 'block';
    this.webgl.domElement.style.width = '100%';
    this.webgl.domElement.style.height = '100%';
    containerEl.appendChild(this.webgl.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      62,
      containerEl.clientWidth / Math.max(1, containerEl.clientHeight),
      0.1,
      80,
    );
    this.camera.position.set(0, 1.35, 1.65);
    this.scene.add(this.camera);

    const initialLayer = data.getLayer(initialState.currentLayerId);
    const initialPickaxe = data.getPickaxe(initialState.equippedPickaxeId);

    this.shaft = new ShaftScene(this.scene, initialLayer);
    this.pickaxe = new PickaxeModel(initialPickaxe);
    this.camera.add(this.pickaxe.root);

    this.oreField = new OreFieldRenderer(this.scene, 64);
    this.cameraController = new CameraController(this.camera, this.webgl.domElement);
    this.chunks = new ChunkPhysicsRenderer(this.scene, 96);
    this.helpers = new HelperRenderer(this.scene);
    this.particles = new ParticleRenderer(this.scene, 240);
    this.worldEvents = new WorldEventsRenderer(this.scene);
    this.postProcessing = new PostProcessing(
      this.webgl,
      this.scene,
      this.camera,
      containerEl.clientWidth,
      Math.max(1, containerEl.clientHeight),
    );

    // Shader warm-up on boot to avoid first-frame stutter
    this.webgl.compile(this.scene, this.camera);

    window.addEventListener('resize', this.handleResize);
  }

  applyQualityPreset(preset: QualityPreset): void {
    this.webgl.setPixelRatio(Math.min(window.devicePixelRatio, preset.maxPixelRatio));
    this.webgl.shadowMap.enabled = preset.shadowsEnabled;
    this.webgl.shadowMap.needsUpdate = true;
    this.postProcessing.setEnabled(preset.bloomEnabled);
    this.particles.setBudget(preset.maxActiveParticles);
    this.oreField.setLodDetail(preset.oreLodDetail);
    this.handleResize();
  }

  triggerLayerTransition(): void {
    this.transitionTimer = 0.65;
    this.cameraController.addShake(0.18);
  }

  render(
    world: IWorld,
    data: GameDataRegistry,
    state: GameStateSnapshot,
    frameDt: number,
    worldEventsSystem?: WorldEventsSystem,
  ): void {
    this.elapsedSeconds += frameDt;

    if (state.currentLayerId !== this.activeLayerId) {
      this.activeLayerId = state.currentLayerId;
      this.shaft.applyLayerAtmosphere(this.scene, data.getLayer(this.activeLayerId));
      this.triggerLayerTransition();
    }

    if (state.equippedPickaxeId !== this.activePickaxeId) {
      this.activePickaxeId = state.equippedPickaxeId;
      this.pickaxe.setPickaxe(data.getPickaxe(this.activePickaxeId));
    }

    this.visibleOreCount = this.oreField.syncFromECS(world, data, frameDt);
    this.helpers.syncFromECS(world, this.elapsedSeconds);
    this.cameraController.update(frameDt);

    const playerPos = this.cameraController.getPlayerPosition();
    const forwardDir = this.cameraController.getForwardDirection();
    this.shaft.updateHeadlamp(playerPos, forwardDir);
    this.chunks.setPlayerPosition(playerPos);

    if (worldEventsSystem) {
      this.worldEvents.sync(worldEventsSystem, playerPos, this.elapsedSeconds);
      this.helpers.setOverdrive(worldEventsSystem.getOverdriveRemaining() > 0);
    }

    if (this.transitionTimer > 0) {
      this.transitionTimer = Math.max(0, this.transitionTimer - frameDt);
      const liftOffset = Math.sin((this.transitionTimer / 0.65) * Math.PI) * 0.55;
      this.camera.position.y += liftOffset;
    }

    this.chunks.update(frameDt);
    this.particles.update(frameDt);
    this.shaft.update(this.elapsedSeconds);
    this.pickaxe.update(frameDt, this.elapsedSeconds);

    if (this.postProcessing.isEnabled()) {
      this.postProcessing.render();
    } else {
      this.webgl.render(this.scene, this.camera);
    }
  }

  getDrawCalls(): number {
    return this.webgl.info.render.calls;
  }

  getMemoryStats(): RenderMemoryStats {
    return {
      drawCalls: this.webgl.info.render.calls,
      triangles: this.webgl.info.render.triangles,
      geometries: this.webgl.info.memory.geometries,
      textures: this.webgl.info.memory.textures,
    };
  }

  getVisibleOreCount(): number {
    return this.visibleOreCount;
  }

  private readonly handleResize = (): void => {
    const width = this.containerEl.clientWidth;
    const height = Math.max(1, this.containerEl.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.webgl.setSize(width, height);
    this.postProcessing.setSize(width, height);
  };

  dispose(): void {
    window.removeEventListener('resize', this.handleResize);
    this.postProcessing.dispose();
    this.worldEvents.dispose();
    this.particles.dispose();
    this.cameraController.dispose();
    this.chunks.dispose();
    this.helpers.dispose();
    this.shaft.dispose();
    this.pickaxe.dispose();
    this.oreField.dispose();
    this.webgl.dispose();
    this.webgl.domElement.remove();
  }
}
