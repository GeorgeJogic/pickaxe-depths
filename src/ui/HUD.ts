import { hasComponent } from 'bitecs';
import { BigNumber } from '@core/BigNumber';
import type { EventBus } from '@core/EventBus';
import { GameStateStore, Selectors } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import type { GameLoop } from '@core/GameLoop';
import type { ECSManager } from '@ecs/world';
import { Health, MineableOre } from '@ecs/components';
import type { EconomySystem } from '@gameplay/EconomySystem';
import type { PrestigeSystem } from '@gameplay/PrestigeSystem';
import type { QuestSystem } from '@gameplay/QuestSystem';
import type { WeatherSystem } from '@gameplay/WeatherSystem';
import type { SaveManager } from '@save/SaveManager';
import type { Renderer } from '@render/Renderer';
import type { InputManager } from '@render/InputManager';
import type { AudioManager } from '@audio/AudioManager';
import type { QualityManager, QualityPresetId } from '@render/QualityManager';
import type { DebugOverlay } from '@tools/DebugOverlay';
import type { WorldEventsSystem } from '@gameplay/WorldEventsSystem';

type TabId = 'upgrades' | 'helpers' | 'pickaxes' | 'quests' | 'prestige';

export class HUD {
  private readonly root: HTMLElement;
  private readonly eventBus: EventBus;
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;
  private readonly economy: EconomySystem;
  private readonly prestige: PrestigeSystem;
  private readonly quests: QuestSystem;
  private readonly weather: WeatherSystem;
  private readonly saveManager: SaveManager;
  private readonly loop: GameLoop;
  private readonly input: InputManager;
  private readonly ecs: ECSManager;
  private readonly audio: AudioManager;
  private readonly quality: QualityManager;
  private readonly debugOverlay: DebugOverlay;
  private readonly worldEvents?: WorldEventsSystem;

  private activeTab: TabId = 'upgrades';
  private lastShopSignature = '';
  private readonly floatLayer: HTMLElement;
  private readonly hoverTip: HTMLElement;
  private readonly bannerEl: HTMLElement;
  private readonly foremanToastEl: HTMLElement;
  private foremanTimer = 0;
  private readonly unsubs: Array<() => void> = [];
  private timerId: number;

  constructor(
    viewport: HTMLElement,
    eventBus: EventBus,
    store: GameStateStore,
    data: GameDataRegistry,
    economy: EconomySystem,
    prestige: PrestigeSystem,
    quests: QuestSystem,
    weather: WeatherSystem,
    saveManager: SaveManager,
    loop: GameLoop,
    _renderer: Renderer,
    input: InputManager,
    ecs: ECSManager,
    audio: AudioManager,
    quality: QualityManager,
    debugOverlay: DebugOverlay,
    worldEvents?: WorldEventsSystem,
  ) {
    this.root = viewport;
    this.eventBus = eventBus;
    this.store = store;
    this.data = data;
    this.economy = economy;
    this.prestige = prestige;
    this.quests = quests;
    this.weather = weather;
    this.saveManager = saveManager;
    this.loop = loop;
    this.input = input;
    this.ecs = ecs;
    this.audio = audio;
    this.quality = quality;
    this.debugOverlay = debugOverlay;
    this.worldEvents = worldEvents;

    this.floatLayer = document.createElement('div');
    this.floatLayer.className = 'floating-layer';
    this.root.appendChild(this.floatLayer);

    this.hoverTip = document.createElement('div');
    this.hoverTip.className = 'ore-tooltip hidden';
    this.root.appendChild(this.hoverTip);

    this.bannerEl = document.createElement('div');
    this.bannerEl.className = 'event-banner hidden';
    this.root.appendChild(this.bannerEl);

    this.foremanToastEl = document.createElement('div');
    this.foremanToastEl.className = 'foreman-toast hidden';
    this.root.appendChild(this.foremanToastEl);

    this.mountLayout();
    this.renderAll();

    this.unsubs.push(
      this.eventBus.on('state:changed', () => this.renderAll()),
      this.eventBus.on('ore:damaged', ({ damage, isCrit }) => {
        const pt = this.input.getLastPointerScreen();
        this.spawnFloatingText(
          isCrit ? `CRIT -${damage}!` : `-${damage}`,
          pt.x,
          pt.y - 16,
          isCrit ? 'float-crit' : 'float-hit',
        );
      }),
      this.eventBus.on('ore:mined', ({ oreId, value, source }) => {
        if (source !== 'player') return;
        const ore = this.data.getOre(oreId);
        const pt = this.input.getLastPointerScreen();
        this.spawnFloatingText(
          `+${BigNumber.from(value).format()}g (${ore.name})`,
          pt.x,
          pt.y - 40,
          'float-gold',
        );
      }),
      this.eventBus.on('tier:unlocked', ({ tier, pickaxeId }) => {
        const pick = this.data.getPickaxe(pickaxeId);
        this.showBanner(`Tier ${tier} Unlocked: ${pick.name}!`);
      }),
      this.eventBus.on('layer:entered', ({ layerId }) => {
        const layer = this.data.getLayer(layerId);
        this.showBanner(`Descending to ${layer.name}`);
      }),
      this.eventBus.on('prestige:started', ({ shardsEarned, newMultiplier }) => {
        this.showBanner(
          `Collapse & Rebuild! +${BigNumber.from(shardsEarned).format()} Shards (${BigNumber.from(newMultiplier).format()}x)`,
        );
      }),
      this.eventBus.on('chest:spawned', () => {
        this.showBanner('A Treasure Chest appeared on the platform!');
      }),
      this.eventBus.on('chest:opened', ({ goldReward, oreId, oreAmount }) => {
        const oreName = this.data.getOre(oreId).name;
        this.showBanner(
          `Treasure! +${BigNumber.from(goldReward).format()}g, +${oreAmount} ${oreName}, 2x Frenzy (15s)!`,
        );
      }),
      this.eventBus.on('lever:pulled', () => {
        this.showBanner('Overcharge Lever Pulled! 2x Helper Speed (12s)');
      }),
      this.eventBus.on('cavein:triggered', () => {
        this.showBanner('Cave-In! Shatter the falling boulders!');
      }),
      this.eventBus.on('boulder:shattered', ({ goldReward }) => {
        const pt = this.input.getLastPointerScreen();
        this.spawnFloatingText(
          `+${BigNumber.from(goldReward).format()}g`,
          pt.x,
          pt.y - 24,
          'float-gold',
        );
      }),
      this.eventBus.on('golem:spawned', () => {
        this.showBanner('A Rock Golem appeared! Helpers slowed 50%!');
      }),
      this.eventBus.on('golem:damaged', ({ damage, isCrit }) => {
        const pt = this.input.getLastPointerScreen();
        this.spawnFloatingText(
          isCrit ? `CRIT -${damage}!` : `-${damage}`,
          pt.x,
          pt.y - 16,
          isCrit ? 'float-crit' : 'float-hit',
        );
      }),
      this.eventBus.on('golem:defeated', ({ goldReward, oreId, oreAmount }) => {
        const oreName = this.data.getOre(oreId).name;
        this.showBanner(
          `Rock Golem Defeated! +${BigNumber.from(goldReward).format()}g & +${oreAmount} ${oreName}!`,
        );
      }),
      this.eventBus.on('foreman:spoke', ({ message }) => {
        this.showForemanToast(message);
      }),
    );

    this.timerId = window.setInterval(() => {
      this.updateLiveStats();
      this.updateHoverTooltip();
    }, 100);
  }

  public showBanner(text: string): void {
    this.bannerEl.textContent = text;
    this.bannerEl.classList.remove('hidden');
    window.setTimeout(() => {
      this.bannerEl.classList.add('hidden');
    }, 2600);
  }

  private mountLayout(): void {
    const topBar = document.createElement('div');
    topBar.className = 'hud-topbar';
    topBar.innerHTML = `
      <div class="stat-pill"><span>Gold</span><strong id="hud-gold">0</strong></div>
      <div class="stat-pill"><span>Click / Auto</span><strong id="hud-dmg">0 / 0s</strong></div>
      <div class="stat-pill"><span>Prestige</span><strong id="hud-prestige">1.00x</strong></div>
      <div class="stat-pill">
        <span>Shaft Layer</span>
        <select id="hud-layer-select" class="layer-select"></select>
      </div>
      <div class="stat-pill">
        <span>Quality</span>
        <select id="hud-quality-select" class="layer-select">
          <option value="auto" selected>Auto</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
          <option value="ultra">Ultra</option>
        </select>
      </div>
      <div class="stat-pill muted"><span>Perf / Cave</span><strong id="hud-perf">60 FPS</strong></div>
      <div id="hud-buffs" class="stat-pill hidden"><span>Status</span><strong id="hud-buffs-text"></strong></div>
      <button id="btn-mute" class="icon-btn">SFX: ON</button>
      <button id="btn-debug" class="icon-btn">F3</button>
    `;
    this.root.appendChild(topBar);

    const muteBtn = document.getElementById('btn-mute');
    muteBtn?.addEventListener('click', () => {
      this.audio.unlock();
      const muted = this.audio.toggleMute();
      muteBtn.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    });

    const debugBtn = document.getElementById('btn-debug');
    debugBtn?.addEventListener('click', () => {
      this.debugOverlay.toggle();
    });

    const qualitySelect = document.getElementById('hud-quality-select') as HTMLSelectElement | null;
    qualitySelect?.addEventListener('change', (e) => {
      const val = (e.target as HTMLSelectElement).value as 'auto' | QualityPresetId;
      this.quality.setMode(val);
    });

    const controlsHint = document.createElement('div');
    controlsHint.className = 'controls-hint';
    controlsHint.textContent =
      'WASD / Arrows: Move  •  Space: Jump  •  Right-Drag / Q,E: Look  •  Left-Click: Mine  •  F: Interact  •  Scroll: Zoom  •  F3: Profiler';
    this.root.appendChild(controlsHint);

    const panel = document.createElement('aside');
    panel.className = 'shop-panel';
    panel.innerHTML = `
      <div class="shop-tabs five-col">
        <button class="tab-btn active" data-tab="upgrades">Upgrades</button>
        <button class="tab-btn" data-tab="helpers">Helpers</button>
        <button class="tab-btn" data-tab="pickaxes">Pickaxes</button>
        <button class="tab-btn" data-tab="quests">Quests</button>
        <button class="tab-btn" data-tab="prestige">Prestige</button>
      </div>
      <div id="shop-content" class="shop-content"></div>
    `;
    this.root.appendChild(panel);

    panel.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = btn.dataset.tab as TabId;
        panel.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.renderShop();
      });
    });

    const layerSelect = document.getElementById('hud-layer-select') as HTMLSelectElement | null;
    layerSelect?.addEventListener('change', (e) => {
      const target = e.target as HTMLSelectElement;
      this.eventBus.emit('command:changeLayer', { layerId: target.value });
    });
  }

  private renderAll(): void {
    const state = this.store.getState();
    const goldEl = document.getElementById('hud-gold');
    const dmgEl = document.getElementById('hud-dmg');
    const prestEl = document.getElementById('hud-prestige');
    const layerSelect = document.getElementById('hud-layer-select') as HTMLSelectElement | null;

    if (goldEl) goldEl.textContent = Selectors.currency(state).format();
    if (dmgEl) {
      dmgEl.textContent = `${Math.round(this.economy.getClickDamage())} / ${this.economy.getTotalHelperDPS().toFixed(0)}s`;
    }
    if (prestEl) {
      prestEl.textContent = `${Selectors.prestigeMultiplier(state).format()}x`;
    }

    if (layerSelect) {
      const layers = this.data.getAllLayers();
      layerSelect.innerHTML = layers
        .filter((l) => state.unlockedLayerIds.includes(l.id))
        .map(
          (l) =>
            `<option value="${l.id}" ${l.id === state.currentLayerId ? 'selected' : ''}>${l.name}</option>`,
        )
        .join('');
    }

    this.renderShop();
  }

  private renderShop(): void {
    const container = document.getElementById('shop-content');
    if (!container) return;
    const state = this.store.getState();

    const sig = `${this.activeTab}|${state.currency}|${state.equippedPickaxeId}|${state.unlockedPickaxeIds.length}|${state.prestigeCount}|${state.claimedQuestIds.length}|${state.stats.totalOresMined}|${state.stats.totalClicks >= 100 ? 1 : 0}|${JSON.stringify(state.upgradeLevels)}|${JSON.stringify(state.helperCounts)}|${JSON.stringify(state.inventory.ores)}`;
    if (sig === this.lastShopSignature) {
      return;
    }
    this.lastShopSignature = sig;
    const prevScrollTop = container.scrollTop;

    if (this.activeTab === 'upgrades') {
      const upgrades = this.data.getAllUpgrades();
      container.innerHTML = upgrades
        .map((u) => {
          const level = state.upgradeLevels[u.id] ?? 0;
          const cost = this.economy.getUpgradeCost(u.id);
          const canBuy = this.economy.canAffordUpgrade(u.id);
          return `
            <div class="shop-card">
              <div class="shop-card-head">
                <strong>${u.name}</strong>
                <span class="badge">Lv ${level}/${u.maxLevel}</span>
              </div>
              <p>${u.description}</p>
              <button class="buy-btn" data-upgrade="${u.id}" ${canBuy ? '' : 'disabled'}>
                ${level >= u.maxLevel ? 'MAXED' : `Buy — ${cost.format()}g`}
              </button>
            </div>
          `;
        })
        .join('');

      container.querySelectorAll<HTMLButtonElement>('[data-upgrade]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.upgrade;
          if (id) this.eventBus.emit('command:buyUpgrade', { upgradeId: id });
        });
      });
    } else if (this.activeTab === 'helpers') {
      const helpers = this.data.getAllHelpers();
      const pickaxeTier = this.data.getPickaxe(state.equippedPickaxeId).tier;
      const rateMult = this.economy.getAutoRateMultiplier();

      container.innerHTML = helpers
        .map((h) => {
          const count = state.helperCounts[h.id] ?? 0;
          const cost = this.economy.getHelperCost(h.id);
          const locked = pickaxeTier < h.requiredTier;
          const canBuy = this.economy.canAffordHelper(h.id);
          const unitDps = (h.baseDamage * h.attackRate * rateMult).toFixed(1);
          return `
            <div class="shop-card">
              <div class="shop-card-head">
                <strong>${h.name}</strong>
                <span class="badge">Owned: ${count}</span>
              </div>
              <p>Type: ${h.kind.toUpperCase()} • ${unitDps} DPS each${locked ? ` • Needs Tier ${h.requiredTier}` : ''}</p>
              <button class="buy-btn" data-helper="${h.id}" ${canBuy ? '' : 'disabled'}>
                ${locked ? `Locked (Tier ${h.requiredTier})` : `Deploy — ${cost.format()}g`}
              </button>
            </div>
          `;
        })
        .join('');

      container.querySelectorAll<HTMLButtonElement>('[data-helper]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.helper;
          if (id) this.eventBus.emit('command:buyHelper', { helperId: id });
        });
      });
    } else if (this.activeTab === 'pickaxes') {
      const pickaxes = this.data.getAllPickaxes();
      container.innerHTML = pickaxes
        .map((p) => {
          const owned = state.unlockedPickaxeIds.includes(p.id);
          const equipped = state.equippedPickaxeId === p.id;
          const canCraft = this.economy.canCraftPickaxe(p.id);
          const oreReqs = Object.entries(p.costOres)
            .map(([oid, qty]) => `${this.data.getOre(oid).name}: ${state.inventory.ores[oid] ?? 0}/${qty}`)
            .join(', ');

          return `
            <div class="shop-card">
              <div class="shop-card-head">
                <strong style="color:${p.color}">${p.name}</strong>
                <span class="badge">Tier ${p.tier}</span>
              </div>
              <p>DMG: ${p.damage} • Crit: ${Math.round(p.critChance * 100)}%</p>
              ${oreReqs ? `<p class="req-line">Needs: ${oreReqs}</p>` : ''}
              <button class="buy-btn" data-pickaxe="${p.id}" ${equipped || (!owned && !canCraft) ? 'disabled' : ''}>
                ${equipped ? 'Equipped' : owned ? 'Equip' : `Craft — ${BigNumber.from(p.costCurrency).format()}g`}
              </button>
            </div>
          `;
        })
        .join('');

      container.querySelectorAll<HTMLButtonElement>('[data-pickaxe]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.pickaxe;
          if (id) this.eventBus.emit('command:craftPickaxe', { pickaxeId: id });
        });
      });
    } else if (this.activeTab === 'quests') {
      const quests = this.data.getAllQuests();
      container.innerHTML = quests
        .map((q) => {
          const progress = Math.min(q.target, Math.floor(this.quests.getProgress(q)));
          const claimed = this.quests.isClaimed(q.id);
          const ready = this.quests.isCompleted(q.id) && !claimed;
          return `
            <div class="shop-card">
              <div class="shop-card-head">
                <strong>${q.title}</strong>
                <span class="badge">${progress} / ${q.target}</span>
              </div>
              <p>${q.description}</p>
              <button class="buy-btn" data-quest="${q.id}" ${ready ? '' : 'disabled'}>
                ${claimed ? 'Claimed' : ready ? `Claim +${BigNumber.from(q.rewardCurrency).format()}g` : `Reward: ${BigNumber.from(q.rewardCurrency).format()}g`}
              </button>
            </div>
          `;
        })
        .join('');

      container.querySelectorAll<HTMLButtonElement>('[data-quest]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.quest;
          if (id && this.quests.claimQuest(id)) {
            this.audio.playTierUnlock();
          }
        });
      });
    } else {
      const pending = this.prestige.getPendingShards();
      const canPrestige = this.prestige.canPrestige();
      const currentShards = Selectors.prestigeShards(state);
      const bankedEntries = Object.entries(state.inventory.ores).filter(([, qty]) => qty > 0);
      const totalBanked = bankedEntries.reduce((sum, [, qty]) => sum + qty, 0);
      const bankedSummary =
        bankedEntries.length > 0
          ? bankedEntries
              .map(([oid, qty]) => `${this.data.getOre(oid).name}: ${qty}`)
              .join(', ')
          : 'Empty';

      container.innerHTML = `
        <div class="shop-card">
          <div class="shop-card-head">
            <strong>Collapse & Rebuild</strong>
            <span class="badge">${currentShards.format()} Shards</span>
          </div>
          <p>Reset gold, pickaxes, helpers, and layers to earn Prestige Shards (+25% permanent multiplier each). Requires 5,000 lifetime gold.</p>
          <p class="req-line">Pending Shards: <strong>+${pending.format()}</strong></p>
          <button id="btn-prestige" class="buy-btn" ${canPrestige ? '' : 'disabled'}>
            ${canPrestige ? `Prestige (+${pending.format()} Shards)` : 'Earn 5K Gold to Prestige'}
          </button>
        </div>
        <div class="shop-card">
          <div class="shop-card-head">
            <strong>Satchel & Save</strong>
            <span class="badge">${totalBanked} / ${state.inventory.capacity}</span>
          </div>
          <p class="req-line">${bankedSummary}</p>
          <div class="btn-stack">
            <button id="btn-sell-all" class="buy-btn">Sell All Banked Ores</button>
            <button id="btn-save-now" class="buy-btn">Save Now</button>
            <button id="btn-export" class="buy-btn">Copy Export String</button>
            <button id="btn-import" class="buy-btn">Import Save String</button>
          </div>
        </div>
      `;

      document.getElementById('btn-prestige')?.addEventListener('click', () => {
        this.eventBus.emit('command:prestige', {});
      });
      document.getElementById('btn-sell-all')?.addEventListener('click', () => {
        const earned = this.economy.sellAllOres();
        if (earned.gt(0)) this.showBanner(`Sold ores for +${earned.format()}g`);
      });
      document.getElementById('btn-save-now')?.addEventListener('click', () => {
        this.saveManager.save();
        this.showBanner('Game Saved!');
      });
      document.getElementById('btn-export')?.addEventListener('click', () => {
        const str = this.saveManager.exportSaveString();
        void navigator.clipboard?.writeText(str);
        this.showBanner('Save string copied to clipboard!');
      });
      document.getElementById('btn-import')?.addEventListener('click', () => {
        const inputStr = window.prompt('Paste your Pickaxe Depths save string:');
        if (inputStr && this.saveManager.importSaveString(inputStr)) {
          this.showBanner('Save imported successfully!');
        } else if (inputStr) {
          this.showBanner('Invalid save string.');
        }
      });
    }
    container.scrollTop = prevScrollTop;
  }

  private showForemanToast(message: string): void {
    this.foremanToastEl.innerHTML = `<strong>Foreman:</strong> ${message}`;
    this.foremanToastEl.classList.remove('hidden');
    window.clearTimeout(this.foremanTimer);
    this.foremanTimer = window.setTimeout(() => {
      this.foremanToastEl.classList.add('hidden');
    }, 5500);
  }

  private updateLiveStats(): void {
    const perfEl = document.getElementById('hud-perf');
    if (perfEl) {
      perfEl.textContent = `${this.loop.getFPS()} FPS | ${this.weather.getCurrentWeather()}`;
    }

    const buffsPill = document.getElementById('hud-buffs');
    const buffsText = document.getElementById('hud-buffs-text');
    if (buffsPill && buffsText && this.worldEvents) {
      const parts: string[] = [];
      const frenzy = this.worldEvents.getFrenzyRemaining();
      const overdrive = this.worldEvents.getOverdriveRemaining();
      const jammed = this.worldEvents.getJammedRemaining();
      const golem = this.worldEvents.getActiveGolem();
      if (frenzy > 0) parts.push(`Frenzy ${Math.ceil(frenzy)}s`);
      if (overdrive > 0) parts.push(`Overdrive ${Math.ceil(overdrive)}s`);
      if (jammed > 0) parts.push(`Jammed ${Math.ceil(jammed)}s`);
      if (golem) parts.push(`Golem ${golem.hp}HP`);

      if (parts.length > 0) {
        buffsText.textContent = parts.join(' • ');
        buffsPill.classList.remove('hidden');
      } else {
        buffsPill.classList.add('hidden');
      }
    }
  }

  private updateHoverTooltip(): void {
    const interact = this.input.getHoveredInteractable();
    const pt = this.input.getLastPointerScreen();
    const outOfReach = this.input.isHoveredOutOfReach();

    if (interact) {
      this.hoverTip.classList.remove('hidden');
      this.hoverTip.style.left = `${pt.x + 16}px`;
      this.hoverTip.style.top = `${pt.y + 16}px`;

      if (interact.kind === 'golem' && this.worldEvents?.getActiveGolem()) {
        const g = this.worldEvents.getActiveGolem()!;
        const pct = Math.max(0, Math.min(100, (g.hp / Math.max(1, g.maxHp)) * 100));
        this.hoverTip.innerHTML = `
          <div class="tip-title" style="color:#f87171">Rock Golem</div>
          <div class="tip-bar"><div class="tip-fill" style="width:${pct}%;background:#ef4444"></div></div>
          <div class="tip-hp">${g.hp} / ${g.maxHp} HP</div>
          ${outOfReach ? '<div class="tip-reach">Move closer</div>' : ''}
        `;
      } else {
        const actionHint =
          interact.kind === 'lever' && this.worldEvents && !this.worldEvents.isLeverReady()
            ? `Cooldown: ${Math.ceil(this.worldEvents.getLeverCooldown())}s`
            : interact.kind === 'boulder'
              ? 'Click to shatter'
              : 'Click or press F';
        this.hoverTip.innerHTML = `
          <div class="tip-title" style="color:#fbbf24">${interact.label}</div>
          <div class="tip-hp">${outOfReach ? 'Move closer' : actionHint}</div>
        `;
      }
      return;
    }

    const eid = this.input.getHoveredEntityId();
    if (
      eid === null ||
      !hasComponent(this.ecs.world, MineableOre, eid) ||
      MineableOre.depleted[eid] === 1
    ) {
      this.hoverTip.classList.add('hidden');
      return;
    }

    const ore = this.data.getOreByIndex(MineableOre.oreTypeIndex[eid]);
    const hp = Math.ceil(Health.current[eid]);
    const maxHp = Math.ceil(Health.max[eid]);
    const pct = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));

    this.hoverTip.classList.remove('hidden');
    this.hoverTip.style.left = `${pt.x + 16}px`;
    this.hoverTip.style.top = `${pt.y + 16}px`;
    this.hoverTip.innerHTML = `
      <div class="tip-title" style="color:${ore.color}">${ore.name} (Tier ${ore.tier})</div>
      <div class="tip-bar"><div class="tip-fill" style="width:${pct}%"></div></div>
      <div class="tip-hp">${hp} / ${maxHp} HP</div>
      ${outOfReach ? '<div class="tip-reach">Move closer</div>' : ''}
    `;
  }

  private spawnFloatingText(text: string, x: number, y: number, cls: string): void {
    const el = document.createElement('div');
    el.className = `float-text ${cls}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.floatLayer.appendChild(el);
    window.setTimeout(() => el.remove(), 750);
  }

  dispose(): void {
    window.clearInterval(this.timerId);
    for (const unsub of this.unsubs) unsub();
    this.unsubs.length = 0;
  }
}
