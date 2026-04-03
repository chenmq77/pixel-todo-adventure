# 实现计划 — Game Todo MVP

## 需求摘要
像素风RPG游戏化Todo：物品驱动任务(lost/pending自动生成find/put-away任务) + 每日派发(日生夜灭,上限5) + 结构化位置(房间→家具→物品+仓库) + 手动任务 + XP/等级

## 技术栈
- [x] 前端: React 18 + TypeScript + Vite + CSS Modules
- [ ] 后端: 无（纯前端，localStorage）

## P1: 基础框架（当前阶段）

### 项目初始化
- `npm create vite@latest` with react-ts template
- 安装依赖: pixelarticons, gh-pages
- 配置 vite.config.ts (base path for GitHub Pages)
- 配置 tsconfig paths

### 像素风主题
- Press Start 2P 字体 (Google Fonts CDN + monospace fallback)
- pixel-theme.css: 像素边框、按钮、卡片、进度条样式
- CSS 变量: 主题色、字体、间距

### 类型定义 (src/types/index.ts)
- Room, Furniture, StorageContainer
- ItemRecord (status: known/pending/lost, priority: high/medium/low)
- Quest (category: find-item/put-away/general, source: auto/manual, status: active/completed/expired/cancelled)
- DailyDispatch, PlayerState, StorageMeta
- GameState (root type for localStorage)

### 预设数据 (src/data/presetRooms.ts)
- 5个房间: bedroom, living-room, kitchen, bathroom, second-bedroom
- 带 icon 映射 (pixelarticons names)

### Storage 层 (src/utils/storage.ts)
- loadGameState(): 读取+parse+version检查+迁移
- saveGameState(): 原子写入单key
- initGameState(): 初始状态(预设房间+空列表+Lv1)
- 迁移链: migrate(oldVersion) → 逐版本升级
- 错误处理: parse失败→提示重置, quota→提示清理

### useGameStore Hook (src/hooks/useGameStore.ts) — 骨架
- state: GameState
- dispatch actions 骨架(后续阶段实现具体逻辑)
- 自动持久化到 localStorage

### App 骨架 (src/App.tsx)
- Header 组件(Lv+XP进度条+任务数)
- Navigation (TaskBoard | SpaceMap | StorageView)
- 基础路由切换(useState tab)

## P2: 物品核心

### useGameStore — 物品操作
- addItem(name, status, location?, priority?)
- changeItemStatus(itemId, newStatus, newLocation?) — 6种转换+XP+quest协调
- editItem(itemId, changes)
- deleteItem(itemId) — 关联quest取消

### 物品添加组件
- ItemForm: 名称+同名检测+状态三选+位置选择/优先级
- LocationPicker: 房间→家具 或 仓库→容器 选择器
- DuplicateDetector: 同名物品列表(名称+状态+位置+日期)

### XP/等级系统 (src/utils/levelSystem.ts)
- addXP(amount): currentExp+amount, 检查升级
- getLevelProgress(): 当前进度百分比
- threshold = level * 100, rollover

## P3: 每日派发

### useDailyDispatch Hook
- checkAndDispatch(): 跨日检测+expired清理+派发
- dispatchAlgorithm(): high按createdAt→rest seeded shuffle→上限5
- replaceIfHigherPriority(): 当天替换机制
- seededRNG: hash(YYYY-MM-DD)

### TaskBoard 组件
- TodayQuests: 自动派发的今日任务
- ManualQuests: 手动任务
- CompletedQuests: 今日已完成
- QuestCard: 任务卡片(find-item/put-away/general)

## P4: 空间地图+房间盘点

### SpaceMap 组件
- RoomList: 房间卡片(pixelarticons图标+家具数+物品数)
- UnplacedItems: 全局pending+lost物品区域

### RoomDetail 组件
- FurnitureList: 家具列表+CRUD+同房间唯一校验
- ItemList: 家具下物品列表
- 房间盘点: 快速批量添加物品(auto known)

## P5: 仓库+搜索

### StorageView 组件
- ContainerList: 仓库容器列表+CRUD+全局唯一
- ContainerDetail: 容器内物品
- 物品移动: 房间↔仓库

### SearchOverlay 组件
- 全局搜索框: 200ms防抖+子串匹配
- 结果列表: 名称+状态+路径+日期
- 空结果引导

## P6: 手动任务+完善

### 手动任务
- TaskForm: 创建/编辑手动任务(general)
- Recurring: isRecurring+combo+重置逻辑

### UI 完善
- LevelUpModal: 升级弹窗+像素风动画
- WelcomeModal: 首次引导
- 各空状态引导文案
- BroadcastChannel 标签检测

## P7: 部署
- gh-pages 配置
- vite.config.ts base path
- package.json deploy script
- README.md

## 实现顺序（P1 具体步骤）
1. npm create vite → 项目骨架
2. 安装依赖 (pixelarticons)
3. src/types/index.ts — 全部类型定义
4. src/data/presetRooms.ts — 预设房间
5. src/utils/storage.ts — storage层
6. src/utils/levelSystem.ts — 等级计算
7. src/hooks/useGameStore.ts — 状态管理骨架
8. src/styles/pixel-theme.css — 像素风主题
9. src/components/Header/ — 状态栏
10. src/components/Navigation/ — 导航
11. src/App.tsx — 组装
12. 验证: npm run dev 可运行

## 风险领域
- localStorage 5MB 限制: MVP数据量小，不是问题
- Press Start 2P 字体加载: CDN+fallback
- pixelarticons 包大小: tree-shakable
