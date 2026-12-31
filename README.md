# Pickaxe Depths

A 3D incremental mining game built with **Three.js**, **TypeScript**, **bitECS**, and **Vite** — featuring autonomous AI helpers, procedural spatial rock Web Audio, active cave events, and 10 ore & pickaxe tiers across 6 mine shaft layers.

## Features

- **3D Mine Shaft & Instanced Rendering**: Cylindrical 3D shaft with procedural PBR rock/wood textures, depth-tinted lighting, `UnrealBloomPass` post-processing, glowing high-tier crystal spikes, and pooled physics ore chunks & spark particles.
- **10 Ore & Pickaxe Tiers across 6 Layers**: Progress from *Wooden Pickaxe* on *Surface Shaft* down to *Void Crystal Pickaxe* in *Abyssal Void* with Zod-validated JSON progression data and `break_infinity.js` big-number math.
- **Autonomous AI Helpers**: Deploy **Auto-Drills**, rail-patrolling **Minecart Haulers**, and A*-navigating **Mining Drones** with Boids separation and atomic ore vein claims (`ClaimSystem`).
- **Active World Events**:
  - **Treasure Chests**: Spawn on the platform and grant gold, banked ores, and a **15s 2× Mining Frenzy**.
  - **Overcharge Lever**: Activates **12s 2× Helper Overdrive** with a 45s cooldown indicator.
  - **Cave-In Hazards & Rock Golems**: Shatter falling boulders before they jam helpers, and defeat dynamic-HP Rock Golems for gold & rare ore jackpots.
  - **Mine Foreman NPC**: Provides contextual progression hints.
- **Procedural Spatial Rock Audio**: Multi-layer Web Audio synthesis (noise buffers, contact cracks, stone fracture, pebble chips, tumbling rubble tail, and `DynamicsCompressorNode` limiter) with HRTF 3D panning synced to the player camera.
- **Quests, Prestige & Persistence**: 5 tracked quests, *Collapse & Rebuild* prestige system (+25% permanent multiplier per shard), 15s autosave, Base64 save export/import, and up to 8 hours of offline idle progress.
- **Performance & Accessibility**: Auto/manual quality presets (`Low / Medium / High / Ultra`), `F3` live profiler overlay, and persistent Accessibility toggles (*High Contrast*, *Reduced Motion*, *Large UI*).

## Controls

| Input | Action |
| :--- | :--- |
| **WASD / Arrow Keys** | Walk / Strafe |
| **Shift** | Sprint (1.5×) |
| **Space** | Jump |
| **Right-Drag / Q, E** | Look Around |
| **Left-Click / Hold** | Mine Ore / Strike Golem & Boulders |
| **F** | Interact (Treasure Chest, Overcharge Lever, Mine Foreman) |
| **Scroll Wheel** | Zoom Camera FOV |
| **F3** | Toggle Performance Profiler |

## Architecture

```text
src/
├── ai/          # HelperAISystem, NavigationGrid (A*), ClaimSystem, HelperSpawner
├── audio/       # Procedural spatial Web Audio (AudioManager)
├── core/        # Container (DI), EventBus, GameLoop (60 Hz), GameState, BigNumber, PluginManager
├── data/        # Zod schemas, DataLoader, and JSON definitions (ores, pickaxes, layers, upgrades, helpers, quests)
├── ecs/         # bitECS components, types, and ECSManager
├── gameplay/    # ClickMiningSystem, EconomySystem, OreSpawner, OreRespawnSystem, Prestige, Quests, Weather, WorldEvents
├── plugins/     # AccessibilityPlugin
├── render/      # Three.js Renderer, ShaftScene, OreFieldRenderer, PickaxeModel, CameraController, InputManager, PostProcessing, QualityManager
├── save/        # SaveManager (localStorage autosave, migration, Base64 export/import, offline progress)
├── styles/      # HUD & accessibility styles
├── tests/       # Vitest unit & simulation suites
├── tools/       # F3 DebugOverlay
└── ui/          # HUD & shop tabs
```

## Getting Started

```bash
# Install dependencies
npm install

# Start development server (http://localhost:5173)
npm run dev

# Run typecheck, linter, unit tests, and production build
npx tsc --noEmit
npm run lint
npm test
npm run build
```

## Deployment

Configured for Vercel via [`vercel.json`](./vercel.json) with Vite build settings and `COOP`/`COEP` headers:

```bash
npx vercel login
npx vercel --prod
```
