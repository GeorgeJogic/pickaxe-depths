import { defineComponent, Types } from 'bitecs';

export const Position = defineComponent({
  x: Types.f32,
  y: Types.f32,
  z: Types.f32,
});

export const Velocity = defineComponent({
  x: Types.f32,
  y: Types.f32,
  z: Types.f32,
});

export const MineableOre = defineComponent({
  oreTypeIndex: Types.ui16,
  tier: Types.ui8,
  respawnTimer: Types.f32,
  respawnDuration: Types.f32,
  depleted: Types.ui8,
  claimedByEntity: Types.ui32,
});

export const Health = defineComponent({
  current: Types.f32,
  max: Types.f32,
});

export const Miner = defineComponent({
  damage: Types.f32,
  attackRate: Types.f32,
  cooldown: Types.f32,
  targetEntity: Types.ui32,
  helperTypeIndex: Types.ui16,
});

export const Drone = defineComponent({
  state: Types.ui8, // 0: Idle, 1: Seek, 2: Mine, 3: Haul, 4: Recharge
  speed: Types.f32,
  hoverPhase: Types.f32,
  cargoAmount: Types.ui16,
  cargoCapacity: Types.ui16,
});

export const CartPath = defineComponent({
  pathIndex: Types.ui16,
  progress: Types.f32,
  speed: Types.f32,
  direction: Types.i8,
});

export const Renderable = defineComponent({
  meshTypeId: Types.ui16,
  variantId: Types.ui16,
  scale: Types.f32,
  visible: Types.ui8,
  dirty: Types.ui8,
});

export const Audible = defineComponent({
  cueId: Types.ui16,
  volume: Types.f32,
  pitch: Types.f32,
  playing: Types.ui8,
});

export const Particle = defineComponent({
  age: Types.f32,
  lifetime: Types.f32,
  size: Types.f32,
  colorHex: Types.ui32,
});

export const CoreComponents = {
  Position,
  Velocity,
  MineableOre,
  Health,
  Miner,
  Drone,
  CartPath,
  Renderable,
  Audible,
  Particle,
} as const;