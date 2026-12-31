import { createWorld, type IWorld } from 'bitecs';
import type { Container } from '@core/Container';
import type { SystemRegistration } from './types';

export class ECSManager {
  public readonly world: IWorld;
  private readonly systems: SystemRegistration[] = [];

  constructor() {
    this.world = createWorld();
  }

  registerSystem(registration: SystemRegistration): void {
    const exists = this.systems.some((s) => s.name === registration.name);
    if (exists) {
      throw new Error(`ECS system already registered: ${registration.name}`);
    }
    this.systems.push(registration);
    this.systems.sort((a, b) => a.priority - b.priority);
  }

  unregisterSystem(name: string): void {
    const idx = this.systems.findIndex((s) => s.name === name);
    if (idx !== -1) {
      this.systems.splice(idx, 1);
    }
  }

  step(dt: number, tick: number, container: Container): void {
    const ctx = {
      world: this.world,
      dt,
      tick,
      container,
    };
    for (let i = 0; i < this.systems.length; i++) {
      this.systems[i].execute(ctx);
    }
  }

  getSystemNames(): readonly string[] {
    return this.systems.map((s) => s.name);
  }
}