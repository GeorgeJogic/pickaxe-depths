import { defineQuery } from 'bitecs';
import { Position } from '@ecs/components';
import type { ECSManager } from '@ecs/world';
import type { GameLoop } from '@core/GameLoop';
import type { Renderer } from '@render/Renderer';
import type { QualityManager } from '@render/QualityManager';

const allPositionedQuery = defineQuery([Position]);

interface PerformanceWithMemory extends Performance {
  memory?: {
    usedJSHeapSize: number;
    jsHeapSizeLimit: number;
  };
}

export class DebugOverlay {
  private readonly el: HTMLElement;
  private readonly loop: GameLoop;
  private readonly renderer: Renderer;
  private readonly ecs: ECSManager;
  private readonly quality: QualityManager;
  private visible = false;
  private timerId: number;

  constructor(
    viewport: HTMLElement,
    loop: GameLoop,
    renderer: Renderer,
    ecs: ECSManager,
    quality: QualityManager,
  ) {
    this.loop = loop;
    this.renderer = renderer;
    this.ecs = ecs;
    this.quality = quality;

    this.el = document.createElement('div');
    this.el.className = 'debug-overlay hidden';
    viewport.appendChild(this.el);

    window.addEventListener('keydown', this.onKeyDown);
    this.timerId = window.setInterval(() => {
      if (this.visible) this.renderStats();
    }, 250);
  }

  toggle(): boolean {
    this.visible = !this.visible;
    this.el.classList.toggle('hidden', !this.visible);
    if (this.visible) this.renderStats();
    return this.visible;
  }

  private renderStats(): void {
    const fps = this.loop.getFPS();
    const mem = this.renderer.getMemoryStats();
    const entities = allPositionedQuery(this.ecs.world).length;
    const perfMem = (performance as PerformanceWithMemory).memory;
    const heapMb = perfMem ? `${(perfMem.usedJSHeapSize / 1048576).toFixed(1)} MB` : 'N/A';

    this.el.innerHTML = `
      <div class="dbg-title">PROFILER (F3)</div>
      <div>FPS: <strong>${fps}</strong> (Tick ${this.loop.getTickCount()})</div>
      <div>Quality: <strong>${this.quality.getPreset().label}${this.quality.isAutoMode() ? ' (Auto)' : ''}</strong></div>
      <div>Draw Calls: <strong>${mem.drawCalls}</strong> / 150 budget</div>
      <div>Triangles: <strong>${mem.triangles.toLocaleString()}</strong></div>
      <div>GPU Mem: <strong>${mem.geometries} geo / ${mem.textures} tex</strong></div>
      <div>ECS Entities: <strong>${entities}</strong></div>
      <div>JS Heap: <strong>${heapMb}</strong></div>
    `;
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (e.code === 'F3') {
      e.preventDefault();
      this.toggle();
    }
  };

  dispose(): void {
    window.clearInterval(this.timerId);
    window.removeEventListener('keydown', this.onKeyDown);
    this.el.remove();
  }
}
