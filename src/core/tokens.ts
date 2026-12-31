import { createToken } from './Container';
import type { EngineConfig } from './config';
import type { EventBus } from './EventBus';
import type { GameStateStore } from './GameState';
import type { ECSManager } from '@ecs/world';
import type { GameDataRegistry } from '@data/DataLoader';
import type { PluginManager } from './PluginManager';
import type { GameLoop } from './GameLoop';
import type { Renderer } from '@render/Renderer';
import type { EconomySystem } from '@gameplay/EconomySystem';
import type { InputManager } from '@render/InputManager';
import type { AudioManager } from '@audio/AudioManager';
import type { PrestigeSystem } from '@gameplay/PrestigeSystem';
import type { QuestSystem } from '@gameplay/QuestSystem';
import type { SaveManager } from '@save/SaveManager';
import type { WeatherSystem } from '@gameplay/WeatherSystem';
import type { QualityManager } from '@render/QualityManager';
import type { DebugOverlay } from '@tools/DebugOverlay';
import type { WorldEventsSystem } from '@gameplay/WorldEventsSystem';

export const Tokens = {
  Config: createToken<EngineConfig>('EngineConfig'),
  EventBus: createToken<EventBus>('EventBus'),
  GameState: createToken<GameStateStore>('GameStateStore'),
  ECS: createToken<ECSManager>('ECSManager'),
  DataRegistry: createToken<GameDataRegistry>('GameDataRegistry'),
  PluginManager: createToken<PluginManager>('PluginManager'),
  GameLoop: createToken<GameLoop>('GameLoop'),
  Renderer: createToken<Renderer>('Renderer'),
  Economy: createToken<EconomySystem>('EconomySystem'),
  Input: createToken<InputManager>('InputManager'),
  Audio: createToken<AudioManager>('AudioManager'),
  Prestige: createToken<PrestigeSystem>('PrestigeSystem'),
  Quests: createToken<QuestSystem>('QuestSystem'),
  Save: createToken<SaveManager>('SaveManager'),
  Weather: createToken<WeatherSystem>('WeatherSystem'),
  Quality: createToken<QualityManager>('QualityManager'),
  DebugOverlay: createToken<DebugOverlay>('DebugOverlay'),
  WorldEvents: createToken<WorldEventsSystem>('WorldEventsSystem'),
} as const;
