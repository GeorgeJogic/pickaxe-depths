export interface EngineConfig {
  readonly fixedStepHz: number;
  readonly fixedDeltaSeconds: number;
  readonly maxFrameDeltaSeconds: number;
  readonly maxSubSteps: number;
  readonly useWebGPU: boolean;
  readonly saveVersion: number;
  readonly autosaveIntervalSeconds: number;
  readonly maxUndoSnapshots: number;
  readonly debugMode: boolean;
}

const FIXED_STEP_HZ = 60;

export const DEFAULT_CONFIG: EngineConfig = Object.freeze({
  fixedStepHz: FIXED_STEP_HZ,
  fixedDeltaSeconds: 1 / FIXED_STEP_HZ,
  maxFrameDeltaSeconds: 0.1,
  maxSubSteps: 5,
  useWebGPU: false,
  saveVersion: 1,
  autosaveIntervalSeconds: 30,
  maxUndoSnapshots: 20,
  debugMode: import.meta.env.DEV,
});