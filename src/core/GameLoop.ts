import type { EngineConfig } from './config';

export type FixedUpdateCallback = (dt: number, tick: number) => void;
export type RenderCallback = (alpha: number, frameDt: number) => void;

export class GameLoop {
  private readonly config: EngineConfig;
  private readonly onFixedUpdate: FixedUpdateCallback;
  private readonly onRender: RenderCallback;

  private running = false;
  private rafId: number | null = null;
  private lastTimestamp = 0;
  private accumulator = 0;
  private tickCount = 0;
  private fps = 0;
  private frameCounter = 0;
  private fpsTimer = 0;

  constructor(
    config: EngineConfig,
    onFixedUpdate: FixedUpdateCallback,
    onRender: RenderCallback,
  ) {
    this.config = config;
    this.onFixedUpdate = onFixedUpdate;
    this.onRender = onRender;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  stop(): void {
    this.running = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  getTickCount(): number {
    return this.tickCount;
  }

  getFPS(): number {
    return this.fps;
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;

    const rawDt = (now - this.lastTimestamp) / 1000;
    this.lastTimestamp = now;

    const frameDt = Math.min(Math.max(rawDt, 0), this.config.maxFrameDeltaSeconds);
    this.accumulator += frameDt;

    this.frameCounter++;
    this.fpsTimer += rawDt;
    if (this.fpsTimer >= 0.5) {
      this.fps = Math.round(this.frameCounter / this.fpsTimer);
      this.frameCounter = 0;
      this.fpsTimer = 0;
    }

    let subSteps = 0;
    const fixedDt = this.config.fixedDeltaSeconds;

    while (this.accumulator >= fixedDt && subSteps < this.config.maxSubSteps) {
      this.tickCount++;
      this.onFixedUpdate(fixedDt, this.tickCount);
      this.accumulator -= fixedDt;
      subSteps++;
    }

    const alpha = this.accumulator / fixedDt;
    this.onRender(alpha, frameDt);

    this.rafId = requestAnimationFrame(this.frame);
  };
}