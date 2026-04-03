# 最终需求规格说明

**来源**: docs/req.md
**精炼过程**: 经过 19 轮 Claude + GPT 挑战
**日期**: 2026-04-03
**状态**: APPROVED (第 11 轮基础版通过，第 12-19 轮物品驱动任务重构)

---

## 1. 需求摘要

打造一个像素风 RPG 游戏化的生活管理工具。核心机制是**物品驱动任务** — 用户记录物品和位置，找不到或没归位的物品自动生成每日任务。系统每天派发寻找/归位任务，用户完成后获得 XP 升级。辅以手动任务（买菜、打扫等）和每日重复习惯。纯前端应用，部署到 GitHub Pages。

## 2. 核心游戏循环

```
添加物品 --> 选状态
  |-- known(有位置) --> 记录到房间/家具/仓库 --> 完成
  |-- pending(手边没归位) --> 进入归位派发池
  |-- lost(找不到了) --> 进入寻找派发池

每日打开 APP:
  清理昨日任务(expired) --> 从池中按优先级派发 --> 生成今日任务(上限5)

完成任务: 找到/归位 --> 选位置 --> 物品变 known --> 获得 XP

物品状态可随时流转(known <-> lost <-> pending)
```

## 3. 物品状态机

### 三种状态
| 状态 | 含义 | 进入条件 |
|------|------|----------|
| known | 位置已知 | 创建时指定位置 / 归位 / 找到 |
| pending | 手边有但没归位 | 创建时选待定 / 拿出来没放回 |
| lost | 找不到了 | 创建时选找不到 / 东西不见了 |

### 六种状态转换

| 转换 | XP | 任务协调 | 说明 |
|------|-----|---------|------|
| lost -> known | +30 | 关联 find quest 自动 complete | 找到了并记录位置 |
| pending -> known | +15 | 关联 put-away quest 自动 complete | 归位了 |
| known -> lost | 0 | 如有 put-away quest 则 cancel，进寻找池 | 东西不见了 |
| known -> pending | 0 | 进归位池 | 拿出来没放回 |
| lost -> pending | 0 | 关联 find quest cancel，进归位池 | 找到但没归位 |
| pending -> lost | 0 | 关联 put-away quest cancel，进寻找池 | 手边的又丢了 |

**XP 规则**: XP 绑定物品状态转换到 known，**无论途径**（通过任务完成或直接编辑状态均给 XP）。

## 4. 用户场景

### 场景 1: 添加物品（统一入口）
- **触发条件**: 点击"添加物品"（任何页面）
- **正常路径**:
  1. 输入物品名称
  2. **同名检测**: 搜索已有同名物品
     - 无同名 -> 继续
     - 有同名 -> 显示列表（名称 + 状态 + 位置 + 添加日期）-> 用户选择"这是同一个"（更新现有）或"这是新的"（创建新记录）
  3. 选择状态: known / pending / lost
     - known: 选位置（房间 -> 家具 或 仓库 -> 容器）
     - pending: 跳过位置
     - lost: 选优先级（high / medium / low，默认 medium）
  4. 保存。pending/lost 物品进入对应派发池，等待每日派发
- **验收标准**:
  - [ ] 三种状态可选
  - [ ] 同名检测 + 多匹配列表（显示添加日期区分）
  - [ ] lost/pending 不立即创建任务
  - [ ] 持久化

### 场景 2: 房间盘点（入口 B）
- **触发条件**: 进入房间 -> 选择家具
- **正常路径**:
  1. 在家具下逐个/批量添加物品名称
  2. 自动 status=known，位置=当前房间/家具
  3. **同名检测**: 同场景 1（如发现同名 lost/pending 物品提示更新）
- **验收标准**:
  - [ ] 从房间入口添加自动 known
  - [ ] 批量录入可用
  - [ ] 同名检测统一

### 场景 3: 每日任务派发
- **触发条件**: 跨日检测（startup + visibilitychange + setInterval 60s）
- **正常路径**:
  1. 标记昨日所有 source=auto 且 status=active 的 Quest 为 expired（不扣分不给 XP）
  2. 收集池: 所有 status=lost 或 status=pending 的物品
  3. 排序:
     - priority=high 的按 createdAt 排序（确定性，排最前）
     - priority=medium + low 合并，用 seeded RNG 打乱（seed = hash(YYYY-MM-DD)，存入 DailyDispatch.seed）
  4. 依序取前 maxDaily(5) 个生成 Quest:
     - lost 物品 -> category='find-item'
     - pending 物品 -> category='put-away'
  5. **严格上限 5**，溢出排队到明天（用户确认 x4）
  6. 已有活跃 auto quest 的物品跳过（不重复）
  7. 保存 DailyDispatch { date, seed, questIds }
- **验收标准**:
  - [ ] 每日自动派发
  - [ ] 昨日任务 expired
  - [ ] 上限严格 5
  - [ ] high 优先选取（不是必定出现，是排在最前）
  - [ ] 不重复派发
  - [ ] seeded RNG 同日同结果

### 场景 3b: 当天替换
- **触发条件**: 用户当天将物品标记为 lost/pending（派发已完成后）
- **正常路径**:
  1. 比较新物品 priority 与当前活跃 auto quest 中最低 priority
  2. 如新物品 priority 更高 -> 替换（被替换 quest 标记 cancelled，不给 XP）
  3. 如不高于 -> 等明天
- **验收标准**:
  - [ ] 替换只发生在新物品优先级更高时
  - [ ] cancelled quest 不给 XP

### 场景 4: 物品变为 known（获得 XP）
- **触发条件**: 任何方式使物品 status 变为 known
- **途径**:
  - 完成 find-item 任务（点击"找到了" -> 选位置）
  - 完成 put-away 任务（点击"归位了" -> 选位置）
  - 直接编辑物品状态为 known 并指定位置
  - 在房间盘点中更新已有物品
- **XP**: lost -> known = 30 XP, pending -> known = 15 XP
- **关联任务**: 如有活跃的关联 auto quest，自动标记为 completed
- **验收标准**:
  - [ ] 任何途径都给 XP
  - [ ] 变为 known 必须指定位置
  - [ ] 关联任务自动 complete

### 场景 4c: 今日未完成
- **触发条件**: 当晚跨日
- **处理**: 所有未完成的 auto quest 自动标记 expired，不扣分。物品仍在池中，明天可能再被抽到
- **验收标准**:
  - [ ] 未完成不扣分
  - [ ] 物品保留在池中

### 场景 5: 手动创建普通任务
- **触发条件**: 点击"新建任务"
- **正常路径**: 输入标题 + 描述（可选）-> 可选"每日重复" -> 创建（source=manual, category=general）
- **XP**: 完成 +20 XP
- **验收标准**:
  - [ ] 手动创建可用
  - [ ] 完成给 20 XP

### 场景 6: 每日重复任务（仅手动任务）
- **适用范围**: 仅 source=manual 的任务。auto quest 本身日生夜灭，不需要 recurring
- **重置触发**: startup + visibilitychange + setInterval(60s)
- **重置逻辑**: lastCompletedDate != today -> 重置为 active，从已完成移回活跃
- **XP**: 每次完成都给 20 XP
- **Combo**: yesterday -> +1, today -> 不变, else -> 0, 首次 = 1
- **验收标准**:
  - [ ] 三种触发均可重置
  - [ ] combo 正确
  - [ ] 每次给 XP

### 场景 7: 编辑和删除 + 状态协调
- **编辑物品**: 名称 / 位置 / 优先级 / 状态均可改
  - 状态变更触发协调（见状态机六种转换）
  - 优先级变更下次派发生效
- **编辑手动任务**: 标题 / 描述可改
- **删除物品**: 关联的 auto quest 标记 cancelled（不给 XP）
- **删除 Furniture**: 该家具下物品 furnitureId=null（仍在房间，仍 known）
- **删除 StorageContainer**: 容器下物品 status=pending, locationType=null（需重新归位）
- **删除手动 Quest**: 直接删除
- **验收标准**:
  - [ ] 六种状态转换协调正确
  - [ ] 删物品取消关联任务
  - [ ] 删家具物品留房间
  - [ ] 删容器物品变 pending

### 场景 8: 搜索物品
- **触发**: 搜索框输入
- **正常路径**: 200ms 防抖 -> 物品名称子串匹配 -> 显示结果（名称 + 状态 + 完整位置路径 + 优先级 + 添加日期）
- **空结果**: "未找到，要记录一个吗？"
- **验收标准**:
  - [ ] 搜索 <=200ms
  - [ ] 路径 + 状态 + 日期显示
  - [ ] 空引导
  - [ ] 支持中文

### 场景 9: 首次使用 / 空状态
- **首次打开**: 欢迎弹窗 + 预设 5 个房间已存在
- **空物品**: "先添加一些物品吧，记录它们的位置！"
- **空任务**: "物品都找到了！或者手动创建一个任务？"
- **空家具**: "给这个房间添加一些家具吧"
- **空仓库**: "创建一个容器来存放不常用的东西"
- **验收标准**: 各空状态有引导文案

### 场景 10: 存储与异常
- **存储策略**: 单 root key `game-todo-data`，JSON 包含所有数据
- **写入**: localStorage.setItem 同步原子；失败 -> 回滚内存 + "保存失败"
- **启动**:
  1. JSON.parse 失败 -> "数据损坏，是否重置？"
  2. version < 3 -> 迁移链 -> 迁移失败提示重置
  3. BroadcastChannel 心跳 -> 检测其他标签页 -> 警告（best-effort）
- **Quota exceeded**: "存储已满，删除已完成任务"
- **时区**: 使用设备本地日期 YYYY-MM-DD，load/focus 时重新计算
- **验收标准**: 原子写入 + 损坏检测 + 迁移 + quota + 标签检测

### 场景 11: 管理家具
- **触发**: 房间详情页点击"添加家具"
- **规则**: 同房间内名称唯一
- **删除级联**: 物品 furnitureId=null（留在房间，仍 known）
- **验收标准**: CRUD + 唯一 + 级联

### 场景 12: 管理仓库
- **触发**: 仓库页面点击"添加容器"
- **规则**: 容器名称全局唯一
- **物品移动**: 可从房间移到仓库容器，也可从仓库移回房间
- **删除级联**: 容器下物品 status=pending, locationType=null
- **验收标准**: CRUD + 唯一 + 移动 + 级联

### 场景 13: 浏览空间地图
- **触发**: 进入物品管理主页
- **正常路径**: 显示房间卡片 -> 点击进入房间详情 -> 家具列表 -> 物品列表
- **仓库入口**: 独立于房间列表
- **验收标准**: 三层导航 + 仓库独立

### 场景 14: 待处理物品
- **位置**: SpaceMap 首页全局区域
- **内容**: 所有 status=pending 或 status=lost 的物品
- **操作**: 分配位置 -> known + XP；设置优先级；改状态
- **验收标准**: 全局可见 + 可操作

### 场景 15: 角色状态
- **显示**: 顶部固定状态栏：像素头像 + Lv.N + XP 进度条 + 已完成 N 个任务
- **新用户**: Lv.1, 0/100 XP, 0 任务
- **验收标准**: 始终可见 + 实时一致

### 场景 16: 升级
- **规则**: threshold = level * 100, rollover = currentExp - threshold
- **效果**: 纯展示（弹窗 + 像素风动画），不解锁功能
- **验收标准**: 升级弹窗 + XP rollover 正确

## 5. 非功能性需求
- **性能**: 50 Quest + 30 Item + 10 Furniture + 5 Container，渲染 < 100ms（桌面 Chrome）
- **安全**: 纯本地存储，无网络
- **数据**: localStorage ~5MB；单 key 原子写入；迁移链 v3
- **字体**: Press Start 2P + monospace fallback
- **图标**: pixelarticons（800+ 免费像素图标）
- **部署**: Vite base path 适配 GitHub Pages
- **单标签**: BroadcastChannel 检测（best-effort）

## 6. 架构

### 完整数据模型

```typescript
// 空间系统
interface Room {
  id: string; name: string; icon: string; order: number;
}
interface Furniture {
  id: string; roomId: string; name: string; order: number;  // 同房间内唯一
}
interface StorageContainer {
  id: string; name: string; order: number;  // 全局唯一
}

// 物品系统
interface ItemRecord {
  id: string;
  name: string;
  locationType: 'room' | 'storage' | null;
  roomId?: string | null;
  furnitureId?: string | null;
  storageContainerId?: string | null;
  status: 'known' | 'pending' | 'lost';
  priority: 'high' | 'medium' | 'low';  // 默认 medium
  createdAt: string;
  updatedAt: string;
}

// 任务系统
interface Quest {
  id: string;
  title: string;
  description?: string;
  category: 'find-item' | 'put-away' | 'general';
  source: 'auto' | 'manual';
  status: 'active' | 'completed' | 'expired' | 'cancelled';
  exp: number;
  itemId?: string | null;
  isRecurring: boolean;  // 仅 manual
  combo: number;
  lastCompletedDate?: string;
  createdAt: string;
  completedAt?: string;
  itemNameSnapshot?: string;
}

// 每日派发
interface DailyDispatch {
  date: string;        // YYYY-MM-DD
  seed: number;        // hash(date) for seeded RNG
  dispatchedQuestIds: string[];
  maxDaily: 5;
}

// 玩家
interface PlayerState {
  level: number; currentExp: number; totalExp: number; questsCompleted: number;
}

// 存储元数据
interface StorageMeta { version: 3; }
```

### 预设房间

| ID | 名称 | 图标 |
|----|------|------|
| bedroom | 卧室 | bed |
| living-room | 客厅 | sofa |
| kitchen | 厨房 | cook |
| bathroom | 卫生间 | bath |
| second-bedroom | 次卧 | bed |

### 游戏规则

| 规则 | 定义 |
|------|------|
| find-item XP | 30（lost -> known） |
| put-away XP | 15（pending -> known） |
| general XP | 20（手动任务） |
| 升级阈值 | level * 100 |
| XP Rollover | currentExp -= threshold |
| 每日派发上限 | 5（严格，溢出排队） |
| 派发优先级 | high 按 createdAt -> rest seeded shuffle |
| 替换规则 | 新物品 priority > 最低活跃 auto quest priority |
| Auto Quest 生命周期 | 日生夜灭（每晚 expired） |
| Combo | yesterday +1 / today 不变 / else 0 / 首次 1 |

### 派发算法（确定性）

```
function dispatch(items, maxDaily, dateStr):
  seed = hash(dateStr)
  pool = items.filter(i => i.status in ['lost','pending'] && !hasActiveAutoQuest(i))
  high = pool.filter(priority='high').sortBy(createdAt)
  rest = pool.filter(priority!='high')
  shuffled = seededShuffle(rest, seed)
  selected = [...high, ...shuffled].slice(0, maxDaily)
  return selected.map(item => createQuest(item))
```

### 组件树

```
App
+-- Header (像素头像 + Lv + XP 进度条 + 任务数)
+-- Navigation (TaskBoard | SpaceMap | StorageView)
+-- TaskBoard
|   +-- TodayQuests (自动派发的今日任务)
|   +-- ManualQuests (手动任务 + recurring)
|   +-- CompletedQuests (今日已完成)
+-- SpaceMap
|   +-- UnplacedItems (pending + lost 物品全局区域)
|   +-- RoomList
|       +-- RoomDetail
|           +-- FurnitureList + ItemList
+-- StorageView
|   +-- ContainerList
|       +-- ContainerDetail + ItemList
+-- SearchOverlay (全局搜索)
+-- TaskForm (手动任务创建/编辑)
+-- ItemForm (物品添加/编辑 + 同名检测)
+-- LocationPicker (位置选择器: 房间->家具 或 仓库->容器)
+-- LevelUpModal (升级弹窗)
+-- WelcomeModal (首次引导)
```

### 技术选型

| 选择 | 理由 |
|------|------|
| React 18 + TypeScript | 类型安全，生态成熟 |
| Vite | 极快开发体验 |
| CSS Modules | 样式隔离 |
| pixelarticons | 像素风图标库 |
| Press Start 2P | 像素风字体 |
| localStorage 单 key | MVP 原子写入 |
| BroadcastChannel | 多标签检测 |
| GitHub Pages (gh-pages) | 零成本部署 |

### 状态管理
- useGameStore 统一管理所有实体
- changeItemStatus() 方法统一处理六种状态转换 + 任务协调
- useDailyDispatch hook 管理每日派发逻辑

### 存储层
- 单 key `game-todo-data` -> JSON 全量
- 启动: parse -> version check -> migrate -> tab detect
- 迁移链: v1 -> v2 -> v3
- 时间: 设备本地日期 YYYY-MM-DD

## 7. 实施计划

### P1: 基础框架
- Vite + React + TS 初始化
- 像素风主题 + pixelarticons + Press Start 2P
- 完整数据模型类型定义
- Storage 层（单 key + 迁移链 + 错误处理）
- 预设房间数据

### P2: 物品核心
- useGameStore 状态管理
- 物品添加（三状态 + 同名检测）
- 物品状态机（六种转换 + XP + 任务协调）
- LocationPicker 位置选择器

### P3: 每日派发
- useDailyDispatch hook
- 派发算法（排序 + seeded RNG + 上限）
- 当天替换机制
- TodayQuests 组件

### P4: 空间地图 + 房间盘点
- 空间地图（房间卡片 -> 家具 -> 物品）
- 家具 CRUD + 唯一校验
- 房间盘点批量录入
- 待处理物品区域

### P5: 仓库 + 搜索
- 仓库容器 CRUD + 唯一校验
- 物品房间/仓库移动
- 全局搜索（防抖 + 路径 + 状态）

### P6: 手动任务 + 游戏化
- 手动任务创建/编辑
- Recurring + Combo
- XP / 等级 / 升级弹窗
- Header 状态栏
- 欢迎引导 + 空状态

### P7: 部署
- GitHub Pages 配置
- BroadcastChannel 标签检测
- 最终测试

## 8. 用户决策记录

| 问题 | 决策 | 轮次 |
|------|------|------|
| MVP 最重要功能 | 物品位置管理 | 1 |
| 找东西含义 | 记录 + 寻找都要 | 1 |
| 同名物品 | 分开管理，列表选择 | 2 |
| 每日 XP 限制 | 不限制 | 2 |
| 日程功能 | 延迟 V2（确认 x3） | 3 |
| questsCompleted | 每次 +1 | 4 |
| 房间设置 | 写死 5 个房间 | 7 |
| 层级深度 | 房间 -> 家具 -> 物品 | 7 |
| 仓库定义 | 独立收纳系统 | 7 |
| 用户房间 | 卧室、客厅、厨房、卫生间、次卧 | 7 |
| 数据升级 | 自动迁移 | 7 |
| 手动任务 | 保留（非物品的日常任务） | 12 |
| 任务派发 | 随机 + 优先级结合 | 12 |
| 主线/支线 | 只是标签，先简单做 | 12 |
| 盘点引导 | V2 再做 | 12 |
| pending 含义 | 手边有没归位 | 12 |
| 高优先级溢出 | 严格上限 5，排队（确认 x4） | 12/14 |
| 未完成任务 | 每晚过期，次日重新抽 | 13 |
| 当天新增物品 | 可替换低优先级任务 | 14 |
| XP 规则 | 任何方式变 known 都给 XP | 15 |
| 升级奖励 | 纯展示（弹窗动画） | 16 |

## 9. 已知风险与权衡

| 风险 | 严重程度 | 缓解措施 |
|------|----------|----------|
| 客户端时钟不准 | 低 | 使用本地日期，load/focus 重算 |
| localStorage 单设备 | 低 | MVP 接受，V2 云同步 |
| 外部字体加载失败 | 低 | monospace fallback |
| 多标签页冲突 | 中 | BroadcastChannel 警告 |
| 高优先级物品排队等待 | 低 | 用户可手动提高优先级 |

## 10. 范围之外（V2+）

- 日程/日历/时间管理
- 自定义房间（增删改）
- 引导式盘点流程
- 多标签页同步
- 数据导出/导入
- 自定义头像
- 成就系统 / 装备系统
- 升级解锁功能
- 完成历史日志

## 11. 审查记录

| 轮次 | 分数 | 结论 | 主题 |
|------|------|------|------|
| 1-6 | 6->9 | APPROVED | 基础版需求 |
| 7-11 | 8->9 | APPROVED | 结构化位置系统 |
| 12 | 7 | CHANGES_REQUESTED | 物品驱动任务重构 |
| 13 | 7 | CHANGES_REQUESTED | 派发生命周期 |
| 14 | 7 | CHANGES_REQUESTED | 当天替换 + RNG |
| 15 | 7 | CHANGES_REQUESTED | XP 规则 + 状态机 |
| 16 | 8 | CHANGES_REQUESTED | 升级 + 重复检测 |
| 17 | 8 | CHANGES_REQUESTED | 统一入口 |
| 18 | 8 | CHANGES_REQUESTED | 同名多匹配 |
| 19 | 8 | CHANGES_REQUESTED | 仓库/时区(已在前轮定义) |
