import { useState, useCallback, useEffect, useRef } from 'react';
import type { GameState, ItemRecord, Quest, Furniture, StorageContainer, ItemStatus, ItemPriority, QuestCategory } from '../types';
import { XP_VALUES, MAX_DAILY_QUESTS } from '../types';
import { loadGameState, saveGameState, createInitialState, generateId, getTodayString, getYesterdayString, hashDateString } from '../utils/storage';
import { addXP, type AddXPResult } from '../utils/levelSystem';

export interface GameStore {
  state: GameState;
  isLoaded: boolean;
  saveError: string | null;
  levelUpInfo: { newLevel: number } | null;
  dismissLevelUp: () => void;

  // 物品操作
  addItem: (name: string, status: ItemStatus, location?: ItemLocation, priority?: ItemPriority) => void;
  changeItemStatus: (itemId: string, newStatus: ItemStatus, newLocation?: ItemLocation) => void;
  editItem: (itemId: string, changes: Partial<Pick<ItemRecord, 'name' | 'priority'>>) => void;
  deleteItem: (itemId: string) => void;
  moveItem: (itemId: string, location: ItemLocation) => void;

  // 家具操作
  addFurniture: (roomId: string, name: string) => string | null;
  editFurniture: (id: string, name: string) => string | null;
  deleteFurniture: (id: string) => void;

  // 仓库操作
  addContainer: (name: string) => string | null;
  editContainer: (id: string, name: string) => string | null;
  deleteContainer: (id: string) => void;

  // 任务操作
  addManualQuest: (title: string, description: string, isRecurring: boolean) => void;
  completeQuest: (questId: string) => void;
  deleteQuest: (questId: string) => void;

  // 每日派发
  runDailyDispatch: () => void;

  // 搜索
  searchItems: (query: string) => ItemRecord[];
}

export interface ItemLocation {
  type: 'room' | 'storage';
  roomId?: string;
  furnitureId?: string;
  storageContainerId?: string;
}

export function useGameStore(): GameStore {
  const [state, setState] = useState<GameState>(createInitialState);
  const [isLoaded, setIsLoaded] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [levelUpInfo, setLevelUpInfo] = useState<{ newLevel: number } | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // 初始化：从 localStorage 加载
  useEffect(() => {
    const saved = loadGameState();
    if (saved) {
      setState(saved);
    }
    setIsLoaded(true);
  }, []);

  // 持久化
  const persist = useCallback((newState: GameState) => {
    setState(newState);
    const result = saveGameState(newState);
    if (!result.ok) {
      setSaveError(
        result.error === 'quota' ? '存储空间已满，请删除一些已完成任务' :
        result.error === 'unavailable' ? '浏览器存储不可用' :
        '保存失败，请重试'
      );
      // 回滚
      setState(stateRef.current);
    } else {
      setSaveError(null);
    }
  }, []);

  // XP helper
  const applyXP = useCallback((currentState: GameState, category: QuestCategory): GameState => {
    const amount = XP_VALUES[category];
    const result: AddXPResult = addXP(currentState.player, amount);
    if (result.leveledUp) {
      setLevelUpInfo({ newLevel: result.newLevel });
    }
    return { ...currentState, player: result.player };
  }, []);

  const dismissLevelUp = useCallback(() => setLevelUpInfo(null), []);

  // --- 物品操作 ---

  const addItem = useCallback((name: string, status: ItemStatus, location?: ItemLocation, priority: ItemPriority = 'medium') => {
    const now = new Date().toISOString();
    const item: ItemRecord = {
      id: generateId(),
      name,
      locationType: location?.type || null,
      roomId: location?.roomId || null,
      furnitureId: location?.furnitureId || null,
      storageContainerId: location?.storageContainerId || null,
      status,
      priority,
      createdAt: now,
      updatedAt: now,
    };

    let newState = { ...stateRef.current, items: [...stateRef.current.items, item] };

    // 如果直接添加为 known，不给 XP（这是初始记录，不是"找到"）
    persist(newState);
  }, [persist]);

  const changeItemStatus = useCallback((itemId: string, newStatus: ItemStatus, newLocation?: ItemLocation) => {
    let s = { ...stateRef.current };
    const itemIdx = s.items.findIndex(i => i.id === itemId);
    if (itemIdx === -1) return;

    const item = s.items[itemIdx];
    const oldStatus = item.status;
    if (oldStatus === newStatus) return;

    // 更新物品
    const updatedItem: ItemRecord = {
      ...item,
      status: newStatus,
      updatedAt: new Date().toISOString(),
    };

    if (newStatus === 'known' && newLocation) {
      updatedItem.locationType = newLocation.type;
      updatedItem.roomId = newLocation.roomId || null;
      updatedItem.furnitureId = newLocation.furnitureId || null;
      updatedItem.storageContainerId = newLocation.storageContainerId || null;
    } else if (newStatus !== 'known') {
      // pending/lost 清除位置
      updatedItem.locationType = null;
      updatedItem.roomId = null;
      updatedItem.furnitureId = null;
      updatedItem.storageContainerId = null;
    }

    s = { ...s, items: s.items.map((i, idx) => idx === itemIdx ? updatedItem : i) };

    // 任务协调
    const linkedQuest = s.quests.find(q =>
      q.itemId === itemId && q.status === 'active' && q.source === 'auto'
    );

    if (newStatus === 'known') {
      // -> known: 给 XP
      const xpCategory = oldStatus === 'lost' ? 'find-item' : 'put-away';
      s = applyXP(s, xpCategory as QuestCategory);

      // 关联任务自动完成
      if (linkedQuest) {
        s = {
          ...s,
          quests: s.quests.map(q =>
            q.id === linkedQuest.id
              ? { ...q, status: 'completed' as const, completedAt: new Date().toISOString() }
              : q
          ),
        };
      }
    } else {
      // -> lost 或 pending: 取消不匹配的任务
      if (linkedQuest) {
        const shouldCancel =
          (newStatus === 'lost' && linkedQuest.category === 'put-away') ||
          (newStatus === 'pending' && linkedQuest.category === 'find-item');

        if (shouldCancel) {
          s = {
            ...s,
            quests: s.quests.map(q =>
              q.id === linkedQuest.id ? { ...q, status: 'cancelled' as const } : q
            ),
          };
        }
      }
    }

    persist(s);
  }, [persist, applyXP]);

  const editItem = useCallback((itemId: string, changes: Partial<Pick<ItemRecord, 'name' | 'priority'>>) => {
    const s = { ...stateRef.current };
    persist({
      ...s,
      items: s.items.map(i =>
        i.id === itemId ? { ...i, ...changes, updatedAt: new Date().toISOString() } : i
      ),
    });
  }, [persist]);

  const deleteItem = useCallback((itemId: string) => {
    const s = { ...stateRef.current };
    persist({
      ...s,
      items: s.items.filter(i => i.id !== itemId),
      quests: s.quests.map(q =>
        q.itemId === itemId && q.status === 'active'
          ? { ...q, status: 'cancelled' as const }
          : q
      ),
    });
  }, [persist]);

  const moveItem = useCallback((itemId: string, location: ItemLocation) => {
    const s = { ...stateRef.current };
    persist({
      ...s,
      items: s.items.map(i =>
        i.id === itemId
          ? {
              ...i,
              locationType: location.type,
              roomId: location.roomId || null,
              furnitureId: location.furnitureId || null,
              storageContainerId: location.storageContainerId || null,
              status: 'known' as const,
              updatedAt: new Date().toISOString(),
            }
          : i
      ),
    });
  }, [persist]);

  // --- 家具操作 ---

  const addFurniture = useCallback((roomId: string, name: string): string | null => {
    const s = stateRef.current;
    const exists = s.furniture.some(f => f.roomId === roomId && f.name === name);
    if (exists) return '同一房间内已有同名家具';

    const maxOrder = s.furniture.filter(f => f.roomId === roomId).reduce((max, f) => Math.max(max, f.order), -1);
    const item: Furniture = { id: generateId(), roomId, name, order: maxOrder + 1 };
    persist({ ...s, furniture: [...s.furniture, item] });
    return null;
  }, [persist]);

  const editFurniture = useCallback((id: string, name: string): string | null => {
    const s = stateRef.current;
    const furn = s.furniture.find(f => f.id === id);
    if (!furn) return '家具不存在';
    const exists = s.furniture.some(f => f.roomId === furn.roomId && f.name === name && f.id !== id);
    if (exists) return '同一房间内已有同名家具';
    persist({ ...s, furniture: s.furniture.map(f => f.id === id ? { ...f, name } : f) });
    return null;
  }, [persist]);

  const deleteFurniture = useCallback((id: string) => {
    const s = stateRef.current;
    persist({
      ...s,
      furniture: s.furniture.filter(f => f.id !== id),
      // 物品 furnitureId 清空，留在房间，仍 known
      items: s.items.map(i => i.furnitureId === id ? { ...i, furnitureId: null, updatedAt: new Date().toISOString() } : i),
    });
  }, [persist]);

  // --- 仓库操作 ---

  const addContainer = useCallback((name: string): string | null => {
    const s = stateRef.current;
    const exists = s.storageContainers.some(c => c.name === name);
    if (exists) return '已有同名容器';
    const maxOrder = s.storageContainers.reduce((max, c) => Math.max(max, c.order), -1);
    const container: StorageContainer = { id: generateId(), name, order: maxOrder + 1 };
    persist({ ...s, storageContainers: [...s.storageContainers, container] });
    return null;
  }, [persist]);

  const editContainer = useCallback((id: string, name: string): string | null => {
    const s = stateRef.current;
    const exists = s.storageContainers.some(c => c.name === name && c.id !== id);
    if (exists) return '已有同名容器';
    persist({ ...s, storageContainers: s.storageContainers.map(c => c.id === id ? { ...c, name } : c) });
    return null;
  }, [persist]);

  const deleteContainer = useCallback((id: string) => {
    const s = stateRef.current;
    persist({
      ...s,
      storageContainers: s.storageContainers.filter(c => c.id !== id),
      // 容器下物品变 pending
      items: s.items.map(i =>
        i.storageContainerId === id
          ? { ...i, status: 'pending' as const, locationType: null, storageContainerId: null, updatedAt: new Date().toISOString() }
          : i
      ),
    });
  }, [persist]);

  // --- 任务操作 ---

  const addManualQuest = useCallback((title: string, description: string, isRecurring: boolean) => {
    const quest: Quest = {
      id: generateId(),
      title,
      description,
      category: 'general',
      source: 'manual',
      status: 'active',
      exp: XP_VALUES.general,
      itemId: null,
      isRecurring,
      combo: 0,
      lastCompletedDate: null,
      createdAt: new Date().toISOString(),
      completedAt: null,
      itemNameSnapshot: null,
    };
    persist({ ...stateRef.current, quests: [...stateRef.current.quests, quest] });
  }, [persist]);

  const completeQuest = useCallback((questId: string) => {
    let s = { ...stateRef.current };
    const quest = s.quests.find(q => q.id === questId);
    if (!quest || quest.status !== 'active') return;

    const today = getTodayString();
    const yesterday = getYesterdayString();

    // 更新 quest
    const updatedQuest: Quest = {
      ...quest,
      status: 'completed',
      completedAt: new Date().toISOString(),
      lastCompletedDate: today,
    };

    // Combo 计算（仅 recurring）
    if (quest.isRecurring) {
      if (quest.lastCompletedDate === yesterday) {
        updatedQuest.combo = quest.combo + 1;
      } else if (quest.lastCompletedDate !== today) {
        updatedQuest.combo = 1;
      }
    }

    s = { ...s, quests: s.quests.map(q => q.id === questId ? updatedQuest : q) };

    // 如果是 auto quest 且关联物品，更新物品状态
    if (quest.source === 'auto' && quest.itemId) {
      const item = s.items.find(i => i.id === quest.itemId);
      if (item && item.status !== 'known') {
        // 注意：实际的位置更新应该通过 UI 的 LocationPicker 触发 changeItemStatus
        // 这里只处理 XP
      }
    }

    // 给 XP
    s = applyXP(s, quest.category);

    persist(s);
  }, [persist, applyXP]);

  const deleteQuest = useCallback((questId: string) => {
    persist({
      ...stateRef.current,
      quests: stateRef.current.quests.filter(q => q.id !== questId),
    });
  }, [persist]);

  // --- 每日派发 ---

  const runDailyDispatch = useCallback(() => {
    const today = getTodayString();
    let s = { ...stateRef.current };

    // 如果今天已经派发过，跳过
    if (s.dailyDispatch.date === today) return;

    // 1. 清理昨日 auto quest -> expired
    s = {
      ...s,
      quests: s.quests.map(q =>
        q.source === 'auto' && q.status === 'active'
          ? { ...q, status: 'expired' as const }
          : q
      ),
    };

    // 2. 收集池
    const pool = s.items.filter(i =>
      (i.status === 'lost' || i.status === 'pending')
    );

    // 3. 排序
    const high = pool
      .filter(i => i.priority === 'high')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const rest = pool.filter(i => i.priority !== 'high');
    const seed = hashDateString(today);
    const shuffled = seededShuffle(rest, seed);

    const candidates = [...high, ...shuffled];

    // 4. 生成 Quest（上限 maxDaily）
    const newQuests: Quest[] = [];
    const now = new Date().toISOString();

    for (const item of candidates) {
      if (newQuests.length >= MAX_DAILY_QUESTS) break;

      const category: QuestCategory = item.status === 'lost' ? 'find-item' : 'put-away';
      const quest: Quest = {
        id: generateId(),
        title: category === 'find-item' ? `找到 ${item.name}` : `归位 ${item.name}`,
        description: '',
        category,
        source: 'auto',
        status: 'active',
        exp: XP_VALUES[category],
        itemId: item.id,
        isRecurring: false,
        combo: 0,
        lastCompletedDate: null,
        createdAt: now,
        completedAt: null,
        itemNameSnapshot: item.name,
      };
      newQuests.push(quest);
    }

    // 5. 更新 DailyDispatch
    s = {
      ...s,
      quests: [...s.quests, ...newQuests],
      dailyDispatch: {
        date: today,
        seed,
        dispatchedQuestIds: newQuests.map(q => q.id),
        maxDaily: MAX_DAILY_QUESTS,
      },
    };

    persist(s);
  }, [persist]);

  // --- 搜索 ---

  const searchItems = useCallback((query: string): ItemRecord[] => {
    if (!query.trim()) return [];
    const lower = query.toLowerCase();
    return stateRef.current.items.filter(i =>
      i.name.toLowerCase().includes(lower)
    );
  }, []);

  return {
    state,
    isLoaded,
    saveError,
    levelUpInfo,
    dismissLevelUp,
    addItem,
    changeItemStatus,
    editItem,
    deleteItem,
    moveItem,
    addFurniture,
    editFurniture,
    deleteFurniture,
    addContainer,
    editContainer,
    deleteContainer,
    addManualQuest,
    completeQuest,
    deleteQuest,
    runDailyDispatch,
    searchItems,
  };
}

// --- Seeded RNG ---

function seededRandom(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function seededShuffle<T>(arr: T[], seed: number): T[] {
  const result = [...arr];
  const rng = seededRandom(seed);
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
