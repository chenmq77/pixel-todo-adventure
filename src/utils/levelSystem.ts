import type { PlayerState } from '../types';
import { LEVEL_THRESHOLD_MULTIPLIER } from '../types';

export function getThreshold(level: number): number {
  return level * LEVEL_THRESHOLD_MULTIPLIER;
}

export function getLevelProgress(player: PlayerState): number {
  const threshold = getThreshold(player.level);
  if (threshold === 0) return 0;
  return Math.min(player.currentExp / threshold, 1);
}

export interface AddXPResult {
  player: PlayerState;
  leveledUp: boolean;
  newLevel: number;
}

export function addXP(player: PlayerState, amount: number): AddXPResult {
  let { level, currentExp, totalExp, questsCompleted } = player;

  currentExp += amount;
  totalExp += amount;
  questsCompleted += 1;

  let leveledUp = false;
  const startLevel = level;

  // 可能连升多级
  while (currentExp >= getThreshold(level)) {
    currentExp -= getThreshold(level);
    level += 1;
    leveledUp = true;
  }

  return {
    player: { level, currentExp, totalExp, questsCompleted },
    leveledUp,
    newLevel: level,
  };
}
