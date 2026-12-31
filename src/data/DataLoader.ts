import { z } from 'zod';
import {
  OreSchema,
  PickaxeSchema,
  UpgradeSchema,
  LayerSchema,
  HelperSchema,
  QuestSchema,
  type OreDef,
  type PickaxeDef,
  type UpgradeDef,
  type LayerDef,
  type HelperDef,
  type QuestDef,
} from './schemas';

import rawOres from './ores.json';
import rawPickaxes from './pickaxes.json';
import rawUpgrades from './upgrades.json';
import rawLayers from './layers.json';
import rawHelpers from './helpers.json';
import rawQuests from './quests.json';

export class GameDataRegistry {
  private readonly ores = new Map<string, OreDef>();
  private readonly oreIndexById = new Map<string, number>();
  private readonly oreIdByIndex: string[] = [];

  private readonly pickaxes = new Map<string, PickaxeDef>();
  private readonly upgrades = new Map<string, UpgradeDef>();
  private readonly layers = new Map<string, LayerDef>();
  private readonly helpers = new Map<string, HelperDef>();
  private readonly quests = new Map<string, QuestDef>();

  loadDefaults(): void {
    this.registerOres(z.array(OreSchema).parse(rawOres));
    this.registerPickaxes(z.array(PickaxeSchema).parse(rawPickaxes));
    this.registerUpgrades(z.array(UpgradeSchema).parse(rawUpgrades));
    this.registerLayers(z.array(LayerSchema).parse(rawLayers));
    this.registerHelpers(z.array(HelperSchema).parse(rawHelpers));
    this.registerQuests(z.array(QuestSchema).parse(rawQuests));
  }

  registerOres(list: readonly OreDef[]): void {
    for (const ore of list) {
      if (!this.ores.has(ore.id)) {
        const index = this.oreIdByIndex.length;
        this.oreIndexById.set(ore.id, index);
        this.oreIdByIndex.push(ore.id);
      }
      this.ores.set(ore.id, ore);
    }
  }

  registerPickaxes(list: readonly PickaxeDef[]): void {
    for (const item of list) this.pickaxes.set(item.id, item);
  }

  registerUpgrades(list: readonly UpgradeDef[]): void {
    for (const item of list) this.upgrades.set(item.id, item);
  }

  registerLayers(list: readonly LayerDef[]): void {
    for (const item of list) this.layers.set(item.id, item);
  }

  registerHelpers(list: readonly HelperDef[]): void {
    for (const item of list) this.helpers.set(item.id, item);
  }

  registerQuests(list: readonly QuestDef[]): void {
    for (const item of list) this.quests.set(item.id, item);
  }

  getOre(id: string): OreDef {
    const ore = this.ores.get(id);
    if (!ore) throw new Error(`Unknown ore id: ${id}`);
    return ore;
  }

  getOreIndex(id: string): number {
    const idx = this.oreIndexById.get(id);
    if (idx === undefined) throw new Error(`Unknown ore index for id: ${id}`);
    return idx;
  }

  getOreByIndex(index: number): OreDef {
    const id = this.oreIdByIndex[index];
    if (!id) throw new Error(`Unknown ore at index: ${index}`);
    return this.getOre(id);
  }

  getAllOres(): readonly OreDef[] {
    return Array.from(this.ores.values()).sort((a, b) => a.tier - b.tier);
  }

  getPickaxe(id: string): PickaxeDef {
    const item = this.pickaxes.get(id);
    if (!item) throw new Error(`Unknown pickaxe id: ${id}`);
    return item;
  }

  getAllPickaxes(): readonly PickaxeDef[] {
    return Array.from(this.pickaxes.values()).sort((a, b) => a.tier - b.tier);
  }

  getUpgrade(id: string): UpgradeDef {
    const item = this.upgrades.get(id);
    if (!item) throw new Error(`Unknown upgrade id: ${id}`);
    return item;
  }

  getAllUpgrades(): readonly UpgradeDef[] {
    return Array.from(this.upgrades.values());
  }

  getLayer(id: string): LayerDef {
    const item = this.layers.get(id);
    if (!item) throw new Error(`Unknown layer id: ${id}`);
    return item;
  }

  getAllLayers(): readonly LayerDef[] {
    return Array.from(this.layers.values()).sort((a, b) => a.depthIndex - b.depthIndex);
  }

  getHelper(id: string): HelperDef {
    const item = this.helpers.get(id);
    if (!item) throw new Error(`Unknown helper id: ${id}`);
    return item;
  }

  getAllHelpers(): readonly HelperDef[] {
    return Array.from(this.helpers.values());
  }

  getQuest(id: string): QuestDef {
    const item = this.quests.get(id);
    if (!item) throw new Error(`Unknown quest id: ${id}`);
    return item;
  }

  getAllQuests(): readonly QuestDef[] {
    return Array.from(this.quests.values());
  }
}
