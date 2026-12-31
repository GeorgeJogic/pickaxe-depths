import * as THREE from 'three';

const PLATFORM_RADIUS = 2.65;
const BASE_EYE_Y = 1.35;
const WALK_SPEED = 3.4;
const SPRINT_MULT = 1.5;
const JUMP_VELOCITY = 4.6;
const GRAVITY = -14.0;

export class CameraController {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;

  private readonly playerPos = new THREE.Vector3(0, BASE_EYE_Y, 1.65);
  private readonly forwardDir = new THREE.Vector3(0, 0, -1);
  private readonly moveVec = new THREE.Vector3();
  private readonly rightVec = new THREE.Vector3();
  private readonly lookTarget = new THREE.Vector3();

  private yaw = 0;
  private pitch = 0.02;
  private targetYaw = 0;
  private targetPitch = 0.02;
  private fov = 62;
  private targetFov = 62;
  private fovPunch = 0;

  private jumpOffsetY = 0;
  private verticalVelocity = 0;
  private isGrounded = true;
  private landingDip = 0;
  private bobPhase = 0;

  private isDragging = false;
  private lastX = 0;
  private lastY = 0;
  private shakeIntensity = 0;

  private readonly keys = new Set<string>();
  private readonly minPitch = -0.65;
  private readonly maxPitch = 0.65;

  constructor(camera: THREE.PerspectiveCamera, domElement: HTMLElement) {
    this.camera = camera;
    this.domElement = domElement;

    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.clearInputs);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  addShake(amount: number): void {
    this.shakeIntensity = Math.min(0.28, this.shakeIntensity + amount);
  }

  addFovPunch(amount: number): void {
    this.fovPunch = THREE.MathUtils.clamp(this.fovPunch + amount, -6, 6);
  }

  getPlayerPosition(): THREE.Vector3 {
    return this.playerPos;
  }

  getForwardDirection(): THREE.Vector3 {
    return this.forwardDir;
  }

  update(rawDt: number): void {
    const dt = Math.min(rawDt, 0.1);
    // Q / E keyboard look rotation
    const turnSpeed = 2.0;
    if (this.keys.has('KeyQ')) this.targetYaw += turnSpeed * dt;
    if (this.keys.has('KeyE')) this.targetYaw -= turnSpeed * dt;

    this.targetPitch = THREE.MathUtils.clamp(this.targetPitch, this.minPitch, this.maxPitch);

    const smooth = 1 - Math.exp(-14 * dt);
    this.yaw = THREE.MathUtils.lerp(this.yaw, this.targetYaw, smooth);
    this.pitch = THREE.MathUtils.lerp(this.pitch, this.targetPitch, smooth);

    // Compute horizontal forward & right vectors from camera yaw
    const sinYaw = Math.sin(this.yaw);
    const cosYaw = Math.cos(this.yaw);
    this.forwardDir.set(
      -sinYaw * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -cosYaw * Math.cos(this.pitch),
    ).normalize();

    this.moveVec.set(0, 0, 0);
    const flatForwardX = -sinYaw;
    const flatForwardZ = -cosYaw;
    this.rightVec.set(cosYaw, 0, -sinYaw);

    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) {
      this.moveVec.x += flatForwardX;
      this.moveVec.z += flatForwardZ;
    }
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) {
      this.moveVec.x -= flatForwardX;
      this.moveVec.z -= flatForwardZ;
    }
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) {
      this.moveVec.x += this.rightVec.x;
      this.moveVec.z += this.rightVec.z;
    }
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) {
      this.moveVec.x -= this.rightVec.x;
      this.moveVec.z -= this.rightVec.z;
    }

    const isSprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const isMoving = this.moveVec.lengthSq() > 0.0001;
    if (isMoving) {
      this.moveVec.normalize();
      const speed = WALK_SPEED * (isSprinting ? SPRINT_MULT : 1.0);
      this.playerPos.x += this.moveVec.x * speed * dt;
      this.playerPos.z += this.moveVec.z * speed * dt;

      // Clamp smoothly to wooden platform radius
      const distSq = this.playerPos.x * this.playerPos.x + this.playerPos.z * this.playerPos.z;
      if (distSq > PLATFORM_RADIUS * PLATFORM_RADIUS) {
        const scale = PLATFORM_RADIUS / Math.sqrt(distSq);
        this.playerPos.x *= scale;
        this.playerPos.z *= scale;
      }
    }

    // Jump & gravity
    if (this.keys.has('Space') && this.isGrounded) {
      this.verticalVelocity = JUMP_VELOCITY;
      this.isGrounded = false;
    }

    if (!this.isGrounded) {
      this.verticalVelocity += GRAVITY * dt;
      this.jumpOffsetY += this.verticalVelocity * dt;
      if (this.jumpOffsetY <= 0) {
        this.jumpOffsetY = 0;
        this.verticalVelocity = 0;
        this.isGrounded = true;
        this.landingDip = -0.095;
        this.addShake(0.035);
      }
    }

    // Rhythmic walk head-bob + landing spring
    let bobX = 0;
    let bobY = 0;
    if (isMoving && this.isGrounded) {
      this.bobPhase += dt * (isSprinting ? 13.5 : 9.5);
      bobY = Math.sin(this.bobPhase) * 0.032;
      bobX = Math.cos(this.bobPhase * 0.5) * 0.018;
    } else {
      this.bobPhase = 0;
    }

    this.landingDip = THREE.MathUtils.lerp(this.landingDip, 0, smooth);
    this.playerPos.y = BASE_EYE_Y + this.jumpOffsetY + this.landingDip + bobY;

    // Smooth FOV + crit FOV punch
    this.fovPunch = THREE.MathUtils.lerp(this.fovPunch, 0, 1 - Math.exp(-10 * dt));
    this.fov = THREE.MathUtils.lerp(this.fov, this.targetFov, smooth);
    const effectiveFov = THREE.MathUtils.clamp(this.fov + this.fovPunch, 38, 82);
    if (Math.abs(this.camera.fov - effectiveFov) > 0.02) {
      this.camera.fov = effectiveFov;
      this.camera.updateProjectionMatrix();
    }

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeIntensity > 0.001) {
      shakeX = (Math.random() - 0.5) * this.shakeIntensity;
      shakeY = (Math.random() - 0.5) * this.shakeIntensity;
      this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 1.4);
    }

    this.camera.position.set(
      this.playerPos.x + this.rightVec.x * bobX + shakeX,
      this.playerPos.y + shakeY,
      this.playerPos.z + this.rightVec.z * bobX,
    );

    const dist = 6.0;
    this.lookTarget.set(
      this.camera.position.x + this.forwardDir.x * dist,
      this.camera.position.y + this.forwardDir.y * dist,
      this.camera.position.z + this.forwardDir.z * dist,
    );
    this.camera.lookAt(this.lookTarget);
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    // Right-click or middle-click drags camera smoothly without interfering with left-click mining
    if (e.button === 2 || e.button === 1) {
      this.isDragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
    }
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.isDragging) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    this.targetYaw -= dx * 0.0055;
    this.targetPitch -= dy * 0.0045;
  };

  private readonly onPointerUp = (): void => {
    this.isDragging = false;
  };

  private readonly onWheel = (e: WheelEvent): void => {
    this.targetFov = THREE.MathUtils.clamp(this.targetFov + e.deltaY * 0.025, 42, 76);
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private readonly clearInputs = (): void => {
    this.keys.clear();
    this.isDragging = false;
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) {
      this.clearInputs();
    }
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT')
    ) {
      return;
    }
    if (e.code === 'Space' && document.activeElement === document.body) {
      e.preventDefault();
    }
    this.keys.add(e.code);
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  dispose(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.clearInputs);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }
}
