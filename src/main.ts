import './styles/main.css';
import { DEFAULT_CONFIG } from '@core/config';
import { Container } from '@core/Container';
import { EventBus } from '@core/EventBus';
import { GameStateStore, createInitialGameState } from '@core/GameState';
import { GameLoop } from '@core/GameLoop';
import { PluginManager } from '@core/PluginManager';
import { Tokens } from '@core/tokens';
import { ECSManager } from '@ecs/world';
import { Position } from '@ecs/components';
import { GameDataRegistry } from '@data/DataLoader';
import { spawnLayerOres } from '@gameplay/OreSpawner';
import { EconomySystem } from '@gameplay/EconomySystem';
import { ClickMiningSystem } from '@gameplay/ClickMiningSystem';
import { oreRespawnSystem } from '@gameplay/OreRespawnSystem';
import { PrestigeSystem } from '@gameplay/PrestigeSystem';
import { QuestSystem } from '@gameplay/QuestSystem';
import { WeatherSystem } from '@gameplay/WeatherSystem';
import { WorldEventsSystem } from '@gameplay/WorldEventsSystem';
import { SaveManager } from '@save/SaveManager';
import { HelperAISystem } from '@ai/HelperAISystem';
import { syncHelpersFromState } from '@ai/HelperSpawner';
import { AudioManager } from '@audio/AudioManager';
import { Renderer } from '@render/Renderer';
import { InputManager } from '@render/InputManager';
import { QualityManager } from '@render/QualityManager';
import { DebugOverlay } from '@tools/DebugOverlay';
import { HUD } from '@ui/HUD';
import { AccessibilityPlugin } from './plugins/AccessibilityPlugin';

function bootstrap(): void {
  const container = new Container();
  const eventBus = new EventBus();
  const dataRegistry = new GameDataRegistry();
  dataRegistry.loadDefaults();

  const gameState = new GameStateStore(
    eventBus,
    createInitialGameState(),
    DEFAULT_CONFIG.maxUndoSnapshots,
  );
  const ecs = new ECSManager();
  const helperAI = new HelperAISystem();
  const weather = new WeatherSystem();

  ecs.registerSystem({
    name: 'HelperAISystem',
    priority: 10,
    execute: helperAI.execute,
  });
  ecs.registerSystem({
    name: 'OreRespawnSystem',
    priority: 20,
    execute: oreRespawnSystem,
  });
  ecs.registerSystem({
    name: 'WeatherSystem',
    priority: 30,
    execute: weather.execute,
  });

  const pluginManager = new PluginManager(container, ecs, dataRegistry);

  const root = document.getElementById('app');
  if (!root) throw new Error('Missing #app root element');
  root.innerHTML = `<div id="viewport" class="viewport-root"></div>`;
  const viewport = document.getElementById('viewport');
  if (!viewport) throw new Error('Missing #viewport element');

  const economy = new EconomySystem(eventBus, gameState, dataRegistry, ecs);
  const worldEvents = new WorldEventsSystem(
    eventBus,
    gameState,
    dataRegistry,
    economy,
    weather,
  );
  economy.setWorldEvents(worldEvents);
  ecs.registerSystem({
    name: 'WorldEventsSystem',
    priority: 35,
    execute: worldEvents.execute,
  });

  const prestige = new PrestigeSystem(eventBus, gameState, dataRegistry, ecs);
  const quests = new QuestSystem(gameState, dataRegistry);
  const saveManager = new SaveManager(gameState, economy);
  const offlineReport = saveManager.loadAndApplyOffline();
  saveManager.startAutosave(15);

  spawnLayerOres(ecs.world, dataRegistry, gameState.getState().currentLayerId);
  syncHelpersFromState(ecs.world, dataRegistry, gameState.getState().helperCounts);

  new ClickMiningSystem(eventBus, gameState, dataRegistry, ecs, economy);

  const audio = new AudioManager();
  const unlockAudioOnce = () => {
    audio.unlock();
    window.removeEventListener('pointerdown', unlockAudioOnce);
    window.removeEventListener('keydown', unlockAudioOnce);
  };
  window.addEventListener('pointerdown', unlockAudioOnce);
  window.addEventListener('keydown', unlockAudioOnce);

  const renderer = new Renderer(viewport, dataRegistry, gameState.getState());
  const quality = new QualityManager();
  quality.onChange((preset) => renderer.applyQualityPreset(preset));
  renderer.applyQualityPreset(quality.getPreset());

  const input = new InputManager(renderer, eventBus, gameState, dataRegistry);
  input.setWorldEvents(worldEvents);

  eventBus.on('helper:purchased', () => {
    syncHelpersFromState(ecs.world, dataRegistry, gameState.getState().helperCounts);
    audio.playUpgrade();
  });

  eventBus.on('upgrade:purchased', () => audio.playUpgrade());
  eventBus.on('tier:unlocked', () => audio.playTierUnlock());
  eventBus.on('prestige:started', () => audio.playTierUnlock());

  eventBus.on('layer:entered', ({ depthIndex }) => {
    audio.setLayerDepth(depthIndex);
    audio.playLayerTransition();
  });

  eventBus.on('ore:damaged', ({ entityId, oreId, isCrit }) => {
    const oreDef = dataRegistry.getOre(oreId);
    const pos = {
      x: Position.x[entityId],
      y: Position.y[entityId],
      z: Position.z[entityId],
    };
    renderer.oreField.triggerHitReaction(entityId, isCrit);
    renderer.pickaxe.triggerRecoil(isCrit);
    renderer.cameraController.addShake(isCrit ? 0.18 : 0.05);
    if (isCrit) {
      renderer.cameraController.addFovPunch(-3.0);
    }
    renderer.particles.spawnSparks(pos.x, pos.y, pos.z, oreDef.color, isCrit ? 16 : 8, isCrit);
    audio.playOreHit(oreDef.audioCue, isCrit, pos);
  });

  eventBus.on('ore:mined', ({ entityId, oreId, source }) => {
    const oreDef = dataRegistry.getOre(oreId);
    const pos = {
      x: Position.x[entityId],
      y: Position.y[entityId],
      z: Position.z[entityId],
    };
    renderer.chunks.spawnBurst(pos.x, pos.y, pos.z, oreDef.color, source === 'player' ? 8 : 4);
    renderer.particles.spawnSparks(pos.x, pos.y, pos.z, oreDef.color, source === 'player' ? 14 : 6, false);
    audio.playOreBreak(pos, oreDef.audioCue, source === 'helper');
    if (source === 'player') {
      renderer.cameraController.addShake(0.12);
    }
  });

  eventBus.on('chest:spawned', () => audio.playChestFanfare());
  eventBus.on('chest:opened', ({ x, y, z }) => {
    audio.playChestFanfare();
    renderer.particles.spawnSparks(x, y + 0.35, z, '#fbbf24', 22, true);
  });
  eventBus.on('lever:pulled', ({ x, y, z }) => {
    audio.playLeverPull();
    renderer.particles.spawnSparks(x, y + 0.7, z, '#22d3ee', 20, true);
    renderer.cameraController.addShake(0.08);
  });
  eventBus.on('cavein:triggered', () => {
    renderer.cameraController.addShake(0.2);
  });
  eventBus.on('boulder:shattered', ({ x, y, z }) => {
    audio.playBoulderShatter();
    renderer.chunks.spawnBurst(x, y, z, '#78716c', 6);
    renderer.particles.spawnSparks(x, y, z, '#f59e0b', 10, false);
    renderer.cameraController.addShake(0.1);
  });
  eventBus.on('golem:damaged', ({ x, y, z, isCrit }) => {
    audio.playGolemHit(false, { x, y, z });
    renderer.pickaxe.triggerRecoil(isCrit);
    renderer.particles.spawnSparks(x, y, z, '#ef4444', isCrit ? 14 : 8, isCrit);
    renderer.cameraController.addShake(isCrit ? 0.16 : 0.06);
  });
  eventBus.on('golem:defeated', ({ x, y, z }) => {
    audio.playGolemHit(true, { x, y, z });
    renderer.chunks.spawnBurst(x, y, z, '#475569', 12);
    renderer.particles.spawnSparks(x, y, z, '#f59e0b', 24, true);
    renderer.cameraController.addShake(0.22);
  });

  let playTimeAcc = 0;
  const gameLoop = new GameLoop(
    DEFAULT_CONFIG,
    (dt, tick) => {
      ecs.step(dt, tick, container);
      playTimeAcc += dt;
      if (playTimeAcc >= 1) {
        const wholeSec = Math.floor(playTimeAcc);
        playTimeAcc -= wholeSec;
        gameState.update('playTime', (s) => ({
          ...s,
          stats: {
            ...s.stats,
            playTimeSeconds: s.stats.playTimeSeconds + wholeSec,
          },
        }));
      }
      eventBus.emit('engine:tick', { tick, dt });
    },
    (_alpha, frameDt) => {
      input.update(frameDt);
      quality.updateAutoQuality(gameLoop.getFPS(), frameDt);
      renderer.render(ecs.world, dataRegistry, gameState.getState(), frameDt, worldEvents);
      audio.updateListener(
        renderer.cameraController.getPlayerPosition(),
        renderer.cameraController.getForwardDirection(),
      );
    },
  );

  const debugOverlay = new DebugOverlay(viewport, gameLoop, renderer, ecs, quality);

  container.register(Tokens.Config, DEFAULT_CONFIG);
  container.register(Tokens.EventBus, eventBus);
  container.register(Tokens.DataRegistry, dataRegistry);
  container.register(Tokens.GameState, gameState);
  container.register(Tokens.ECS, ecs);
  container.register(Tokens.PluginManager, pluginManager);
  container.register(Tokens.GameLoop, gameLoop);
  container.register(Tokens.Renderer, renderer);
  container.register(Tokens.Economy, economy);
  container.register(Tokens.Input, input);
  container.register(Tokens.Audio, audio);
  container.register(Tokens.Prestige, prestige);
  container.register(Tokens.Quests, quests);
  container.register(Tokens.Save, saveManager);
  container.register(Tokens.Weather, weather);
  container.register(Tokens.Quality, quality);
  container.register(Tokens.DebugOverlay, debugOverlay);
  container.register(Tokens.WorldEvents, worldEvents);

  const hud = new HUD(
    viewport,
    eventBus,
    gameState,
    dataRegistry,
    economy,
    prestige,
    quests,
    weather,
    saveManager,
    gameLoop,
    renderer,
    input,
    ecs,
    audio,
    quality,
    debugOverlay,
    worldEvents,
  );
  pluginManager.registerPlugin(AccessibilityPlugin);
  pluginManager.mountAllUI(viewport);

  if (offlineReport) {
    hud.showBanner(
      `Welcome back! Earned +${offlineReport.earnedGold.format()}g while away (${offlineReport.elapsedSeconds}s).`,
    );
  }

  gameLoop.start();
  eventBus.emit('engine:booted', { timestamp: Date.now() });
}

bootstrap();
