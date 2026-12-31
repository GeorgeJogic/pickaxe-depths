import * as THREE from 'three';
import type { EventBus } from '@core/EventBus';
import type { GameStateStore } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import {
  FOREMAN_POSITION,
  LEVER_POSITION,
  type WorldEventsSystem,
} from '@gameplay/WorldEventsSystem';
import type { Renderer } from './Renderer';
import type { InteractableHit } from './WorldEventsRenderer';

const MAX_MINE_REACH = 9.5;
const MAX_INTERACT_REACH = 4.2;

export class InputManager {
  private readonly renderer: Renderer;
  private readonly eventBus: EventBus;
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;
  private worldEvents?: WorldEventsSystem;

  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();

  private isHolding = false;
  private holdTimer = 0;
  private hoveredEntityId: number | null = null;
  private hoveredOutOfReach = false;
  private hoveredInteractable: InteractableHit | null = null;
  private lastScreenX = 0;
  private lastScreenY = 0;

  constructor(
    renderer: Renderer,
    eventBus: EventBus,
    store: GameStateStore,
    data: GameDataRegistry,
  ) {
    this.renderer = renderer;
    this.eventBus = eventBus;
    this.store = store;
    this.data = data;

    const el = this.renderer.webgl.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    window.addEventListener('blur', this.onPointerUp);
    window.addEventListener('keydown', this.onKeyDown);
  }

  setWorldEvents(worldEvents: WorldEventsSystem): void {
    this.worldEvents = worldEvents;
  }

  getHoveredEntityId(): number | null {
    return this.hoveredEntityId;
  }

  isHoveredOutOfReach(): boolean {
    return this.hoveredOutOfReach;
  }

  getHoveredInteractable(): InteractableHit | null {
    return this.hoveredInteractable;
  }

  getLastPointerScreen(): { x: number; y: number } {
    return { x: this.lastScreenX, y: this.lastScreenY };
  }

  update(dt: number): void {
    if (!this.isHolding) return;
    const pickaxe = this.data.getPickaxe(this.store.getState().equippedPickaxeId);
    const swingInterval = 1 / (pickaxe.swingSpeed * 2.8);
    this.holdTimer += dt;
    if (this.holdTimer >= swingInterval) {
      this.holdTimer = 0;
      this.tryMineAtPointer();
    }
  }

  private updatePointer(e: PointerEvent): void {
    const rect = this.renderer.webgl.domElement.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.lastScreenX = e.clientX;
    this.lastScreenY = e.clientY;
  }

  private raycastInteractable(): InteractableHit | null {
    this.raycaster.setFromCamera(this.pointer, this.renderer.camera);
    return this.renderer.worldEvents.raycast(this.raycaster);
  }

  private raycastOre(): { entityId: number; distance: number } | null {
    this.raycaster.setFromCamera(this.pointer, this.renderer.camera);
    const mesh = this.renderer.oreField.getInstancedMesh();
    const hits = this.raycaster.intersectObject(mesh, false);
    if (hits.length > 0 && hits[0].instanceId !== undefined) {
      const entityId = this.renderer.oreField.getEntityIdForInstance(hits[0].instanceId);
      if (entityId !== undefined) {
        return { entityId, distance: hits[0].distance };
      }
    }
    return null;
  }

  private handleInteractable(hit: InteractableHit): boolean {
    if (!this.worldEvents) return false;

    if (hit.kind === 'golem' && hit.distance <= MAX_MINE_REACH) {
      this.renderer.pickaxe.triggerSwing();
      return this.worldEvents.hitGolem(this.lastScreenX, this.lastScreenY);
    }
    if (hit.kind === 'boulder' && hit.id !== undefined && hit.distance <= MAX_MINE_REACH) {
      this.renderer.pickaxe.triggerSwing();
      return this.worldEvents.hitBoulder(hit.id);
    }
    if (hit.kind === 'chest' && hit.distance <= MAX_INTERACT_REACH) {
      return this.worldEvents.openChest();
    }
    if (hit.kind === 'lever' && hit.distance <= MAX_INTERACT_REACH) {
      return this.worldEvents.pullLever();
    }
    if (hit.kind === 'foreman' && hit.distance <= MAX_INTERACT_REACH) {
      this.worldEvents.talkToForeman();
      return true;
    }
    return false;
  }

  private tryInteractNearestWithE(): void {
    if (!this.worldEvents) return;
    if (this.hoveredInteractable && this.handleInteractable(this.hoveredInteractable)) {
      return;
    }

    const pos = this.renderer.cameraController.getPlayerPosition();
    const chest = this.worldEvents.getActiveChest();
    if (chest && !chest.opened) {
      const d = Math.hypot(pos.x - chest.x, pos.z - chest.z);
      if (d <= 2.6 && this.worldEvents.openChest()) return;
    }

    const dLever = Math.hypot(pos.x - LEVER_POSITION.x, pos.z - LEVER_POSITION.z);
    if (dLever <= 2.4 && this.worldEvents.pullLever()) return;

    const dForeman = Math.hypot(pos.x - FOREMAN_POSITION.x, pos.z - FOREMAN_POSITION.z);
    if (dForeman <= 2.5) {
      this.worldEvents.talkToForeman();
    }
  }

  private tryMineAtPointer(): void {
    const interactHit = this.raycastInteractable();
    if (interactHit && this.handleInteractable(interactHit)) {
      return;
    }

    this.renderer.pickaxe.triggerSwing();
    const hit = this.raycastOre();
    if (hit && hit.distance <= MAX_MINE_REACH) {
      this.eventBus.emit('command:mine', {
        entityId: hit.entityId,
        screenX: this.lastScreenX,
        screenY: this.lastScreenY,
      });
    }
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    this.updatePointer(e);
    this.isHolding = true;
    this.holdTimer = 0;
    this.tryMineAtPointer();
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    this.updatePointer(e);
    const interactHit = this.raycastInteractable();
    if (interactHit) {
      this.hoveredInteractable = interactHit;
      this.hoveredEntityId = null;
      const limit =
        interactHit.kind === 'golem' || interactHit.kind === 'boulder'
          ? MAX_MINE_REACH
          : MAX_INTERACT_REACH;
      this.hoveredOutOfReach = interactHit.distance > limit;
      this.renderer.webgl.domElement.style.cursor = this.hoveredOutOfReach
        ? 'not-allowed'
        : 'pointer';
      return;
    }

    this.hoveredInteractable = null;
    const hit = this.raycastOre();
    if (hit) {
      this.hoveredEntityId = hit.entityId;
      this.hoveredOutOfReach = hit.distance > MAX_MINE_REACH;
      this.renderer.webgl.domElement.style.cursor = this.hoveredOutOfReach
        ? 'not-allowed'
        : 'crosshair';
    } else {
      this.hoveredEntityId = null;
      this.hoveredOutOfReach = false;
      this.renderer.webgl.domElement.style.cursor = 'default';
    }
  };

  private readonly onPointerUp = (): void => {
    this.isHolding = false;
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'KeyF' && !e.repeat) {
      this.tryInteractNearestWithE();
    }
  };

  dispose(): void {
    const el = this.renderer.webgl.domElement;
    el.removeEventListener('pointerdown', this.onPointerDown);
    el.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    window.removeEventListener('blur', this.onPointerUp);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}
