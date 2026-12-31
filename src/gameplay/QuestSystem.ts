import { BigNumber } from '@core/BigNumber';
import { GameStateStore, Selectors } from '@core/GameState';
import type { GameDataRegistry } from '@data/DataLoader';
import type { QuestDef } from '@data/schemas';

export class QuestSystem {
  private readonly store: GameStateStore;
  private readonly data: GameDataRegistry;

  constructor(store: GameStateStore, data: GameDataRegistry) {
    this.store = store;
    this.data = data;
  }

  getProgress(quest: QuestDef): number {
    const s = this.store.getState();
    switch (quest.metric) {
      case 'totalOresMined':
        return s.stats.totalOresMined;
      case 'totalClicks':
        return s.stats.totalClicks;
      case 'totalCurrencyEarned':
        return BigNumber.from(s.stats.totalCurrencyEarned).toNumber();
      case 'prestigeCount':
        return s.prestigeCount;
    }
  }

  isCompleted(questId: string): boolean {
    const q = this.data.getQuest(questId);
    return this.getProgress(q) >= q.target;
  }

  isClaimed(questId: string): boolean {
    return this.store.getState().claimedQuestIds.includes(questId);
  }

  claimQuest(questId: string): boolean {
    if (this.isClaimed(questId) || !this.isCompleted(questId)) return false;
    const q = this.data.getQuest(questId);
    const reward = BigNumber.from(q.rewardCurrency);

    this.store.update(`claimQuest:${questId}`, (s) => ({
      ...s,
      currency: Selectors.currency(s).add(reward).toJSON(),
      claimedQuestIds: [...s.claimedQuestIds, questId],
      stats: {
        ...s.stats,
        totalCurrencyEarned: BigNumber.from(s.stats.totalCurrencyEarned).add(reward).toJSON(),
      },
    }));
    return true;
  }
}
