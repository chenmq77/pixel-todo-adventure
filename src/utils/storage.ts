import type { GameState } from '../types';
import { CURRENT_VERSION, MAX_DAILY_QUESTS } from '../types';
import { PRESET_ROOMS } from '../data/presetRooms';

const STORAGE_KEY = 'game-todo-data';

// --- 初始状态 ---

export function createInitialState(): GameState {
  const today = new Date().toISOString().split('T')[0];
  return {
    meta: { version: CURRENT_VERSION },
    rooms: [...PRESET_ROOMS],
    furniture: [],
    storageContainers: [],
    items: [],
    quests: [],
    dailyDispatch: {
      date: today,
      seed: hashDateString(today),
      dispatchedQuestIds: [],
      maxDaily: MAX_DAILY_QUESTS,
    },
    player: {
      level: 1,
      currentExp: 0,
      totalExp: 0,
      questsCompleted: 0,
    },
  };
}

// --- 读取 ---

export function loadGameState(): GameState | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as GameState;

    // 版本检查 + 迁移
    if (parsed.meta.version < CURRENT_VERSION) {
      return migrateState(parsed);
    }

    return parsed;
  } catch {
    // JSON parse 失败 = 数据损坏
    return null;
  }
}

// --- 写入 ---

export type SaveResult = { ok: true } | { ok: false; error: 'quota' | 'unavailable' | 'unknown' };

export function saveGameState(state: GameState): SaveResult {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return { ok: true };
  } catch (e: unknown) {
    if (e instanceof DOMException) {
      if (e.name === 'QuotaExceededError' || e.code === 22) {
        return { ok: false, error: 'quota' };
      }
      if (e.name === 'SecurityError') {
        return { ok: false, error: 'unavailable' };
      }
    }
    return { ok: false, error: 'unknown' };
  }
}

// --- 可用性检测 ---

export function isStorageAvailable(): boolean {
  const testKey = '__game_todo_test__';
  try {
    localStorage.setItem(testKey, '1');
    localStorage.removeItem(testKey);
    return true;
  } catch {
    return false;
  }
}

// --- 重置 ---

export function resetGameState(): void {
  localStorage.removeItem(STORAGE_KEY);
}

// --- 迁移链 ---

function migrateState(state: GameState): GameState {
  let current = { ...state };

  // v1 -> v2: 添加结构化位置字段
  if (current.meta.version < 2) {
    current = migrateV1toV2(current);
  }

  // v2 -> v3: 添加 priority, source, DailyDispatch
  if (current.meta.version < 3) {
    current = migrateV2toV3(current);
  }

  current.meta.version = CURRENT_VERSION;
  saveGameState(current);
  return current;
}

function migrateV1toV2(state: GameState): GameState {
  // v1 had free-text locations, v2 has structured
  // For items without structured location, set to pending
  const items = (state.items || []).map(item => ({
    ...item,
    locationType: item.locationType || null,
    roomId: item.roomId || null,
    furnitureId: item.furnitureId || null,
    storageContainerId: item.storageContainerId || null,
    status: item.locationType ? item.status : 'pending' as const,
  }));

  return {
    ...state,
    items,
    rooms: state.rooms?.length ? state.rooms : [...PRESET_ROOMS],
    furniture: state.furniture || [],
    storageContainers: state.storageContainers || [],
    meta: { version: 2 },
  };
}

function migrateV2toV3(state: GameState): GameState {
  const today = new Date().toISOString().split('T')[0];

  // Add priority to items
  const items = (state.items || []).map(item => ({
    ...item,
    priority: item.priority || 'medium' as const,
  }));

  // Add source to quests
  const quests = (state.quests || []).map(quest => ({
    ...quest,
    source: quest.source || 'manual' as const,
  }));

  return {
    ...state,
    items,
    quests,
    dailyDispatch: state.dailyDispatch || {
      date: today,
      seed: hashDateString(today),
      dispatchedQuestIds: [],
      maxDaily: MAX_DAILY_QUESTS,
    },
    meta: { version: 3 },
  };
}

// --- 工具函数 ---

export function hashDateString(dateStr: string): number {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    const char = dateStr.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0; // 转为32位整数
  }
  return Math.abs(hash);
}

export function getTodayString(): string {
  return new Date().toISOString().split('T')[0];
}

export function getYesterdayString(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().split('T')[0];
}

export function generateId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
