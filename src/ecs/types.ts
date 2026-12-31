import type { IWorld } from 'bitecs';
import type { Container } from '@core/Container';

export interface SystemContext {
  readonly world: IWorld;
  readonly dt: number;
  readonly tick: number;
  readonly container: Container;
}

export type ECSSystem = (ctx: SystemContext) => void;

export interface SystemRegistration {
  readonly name: string;
  readonly priority: number;
  readonly execute: ECSSystem;
}