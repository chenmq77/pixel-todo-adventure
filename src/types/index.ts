// ============================================
// Game Todo — 完整类型定义
// ============================================

// --- 空间系统 ---

export interface Room {
  id: string;
  name: string;
  icon: string; // pixelarticons name
  order: number;
}

export interface Furniture {
  id: string;
  roomId: string;
  name: string; // 同房间内唯一
  order: number;
}

export interface StorageContainer {
  id: string;
  name: string; // 全局唯一
  order: number;
}

// --- 物品系统 ---

export type ItemStatus = 'known' | 'pending' | 'lost';
export type ItemPriority = 'high' | 'medium' | 'low';

export interface ItemRecord {
  id: string;
  name: string;
  locationType: 'room' | 'storage' | null;
  roomId: string | null;
  furnitureId: string | null;
  storageContainerId: string | null;
  status: ItemStatus;
  priority: ItemPriority;
  createdAt: string;
  updatedAt: string;
}

// --- 任务系统 ---

export type QuestCategory = 'find-item' | 'put-away' | 'general';
export type QuestSource = 'auto' | 'manual';
export type QuestStatus = 'active' | 'completed' | 'expired' | 'cancelled';

export interface Quest {
  id: string;
  title: string;
  description: string;
  category: QuestCategory;
  source: QuestSource;
  status: QuestStatus;
  exp: number;
  itemId: string | null;
  isRecurring: boolean; // 仅 manual
  combo: number;
  lastCompletedDate: string | null; // YYYY-MM-DD
  createdAt: string;
  completedAt: string | null;
  itemNameSnapshot: string | null;
}

// --- 每日派发 ---

export interface DailyDispatch {
  date: string; // YYYY-MM-DD
  seed: number;
  dispatchedQuestIds: string[];
  maxDaily: number;
}

// --- 玩家 ---

export interface PlayerState {
  level: number;
  currentExp: number;
  totalExp: number;
  questsCompleted: number;
}

// --- 存储 ---

export interface StorageMeta {
  version: number;
}

// --- 根状态 ---

export interface GameState {
  meta: StorageMeta;
  rooms: Room[];
  furniture: Furniture[];
  storageContainers: StorageContainer[];
  items: ItemRecord[];
  quests: Quest[];
  dailyDispatch: DailyDispatch;
  player: PlayerState;
}

// --- XP 常量 ---

export const XP_VALUES = {
  'find-item': 30,  // lost -> known
  'put-away': 15,   // pending -> known
  'general': 20,    // 手动任务
} as const;

export const LEVEL_THRESHOLD_MULTIPLIER = 100; // threshold = level * 100
export const MAX_DAILY_QUESTS = 5;
export const CURRENT_VERSION = 3;
