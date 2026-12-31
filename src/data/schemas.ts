import { z } from 'zod';

const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a 6-digit hex color');

export const OreSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tier: z.number().int().min(1),
  baseHealth: z.number().positive(),
  baseValue: z.string().min(1),
  respawnSeconds: z.number().positive(),
  color: HexColorSchema,
  emissiveColor: HexColorSchema.optional(),
  emissiveIntensity: z.number().min(0).default(0),
  roughness: z.number().min(0).max(1).default(0.75),
  metalness: z.number().min(0).max(1).default(0.1),
  audioCue: z.string().min(1),
});

export const PickaxeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  tier: z.number().int().min(1),
  damage: z.number().positive(),
  critChance: z.number().min(0).max(1),
  critMultiplier: z.number().min(1),
  swingSpeed: z.number().positive(),
  costCurrency: z.string().min(1),
  costOres: z.record(z.string(), z.number().int().positive()).default({}),
  unlocksOreId: z.string().min(1),
  unlocksLayerId: z.string().optional(),
  color: HexColorSchema,
});

export const UpgradeEffectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('clickDamageMult'), valuePerLevel: z.number().positive() }),
  z.object({ type: z.literal('critChanceAdd'), valuePerLevel: z.number().positive() }),
  z.object({ type: z.literal('autoRateMult'), valuePerLevel: z.number().positive() }),
  z.object({ type: z.literal('oreValueMult'), valuePerLevel: z.number().positive() }),
  z.object({ type: z.literal('offlineEfficiencyAdd'), valuePerLevel: z.number().positive() }),
  z.object({ type: z.literal('inventoryCapacityAdd'), valuePerLevel: z.number().int().positive() }),
]);

export const UpgradeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  baseCost: z.string().min(1),
  costGrowth: z.number().gt(1),
  maxLevel: z.number().int().positive(),
  effect: UpgradeEffectSchema,
  requiredTier: z.number().int().min(1).default(1),
});

export const LayerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  depthIndex: z.number().int().min(0),
  requiredTier: z.number().int().min(1),
  wallColor: HexColorSchema,
  ambientColor: HexColorSchema,
  fogDensity: z.number().min(0).max(1),
  oreWeights: z.record(z.string(), z.number().positive()),
  hazardType: z.enum(['none', 'drips', 'dust', 'gas', 'lava']).default('none'),
});

export const HelperSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  kind: z.enum(['drill', 'cart', 'drone']),
  baseCost: z.string().min(1),
  costGrowth: z.number().gt(1),
  baseDamage: z.number().positive(),
  attackRate: z.number().positive(),
  moveSpeed: z.number().min(0),
  requiredTier: z.number().int().min(1),
});

export const QuestSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  metric: z.enum(['totalOresMined', 'totalClicks', 'totalCurrencyEarned', 'prestigeCount']),
  target: z.number().positive(),
  rewardCurrency: z.string().min(1),
});

export type OreDef = z.infer<typeof OreSchema>;
export type PickaxeDef = z.infer<typeof PickaxeSchema>;
export type UpgradeDef = z.infer<typeof UpgradeSchema>;
export type LayerDef = z.infer<typeof LayerSchema>;
export type HelperDef = z.infer<typeof HelperSchema>;
export type QuestDef = z.infer<typeof QuestSchema>;
