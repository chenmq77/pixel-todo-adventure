# Pixel Todo Adventure

一个像素风 RPG 游戏化的生活管理工具。把日常物品管理和任务系统变成一场冒险！

## 核心玩法

- **物品驱动任务** — 记录物品和位置，找不到或没归位的物品自动生成每日任务
- **状态流转** — 物品有三种状态：已归位(known)、待归位(pending)、丢失(lost)
- **经验升级** — 完成任务获得 XP，积累升级，像玩 RPG 一样管理生活
- **每日派发** — 系统每天自动从任务池派发寻找/归位任务（上限5个）
- **手动任务** — 也支持添加买菜、打扫等自定义任务和每日习惯

## 技术栈

- **React 19** + **TypeScript**
- **Vite 8** 构建工具
- **CSS Modules** + 像素风主题
- **localStorage** 本地持久化
- **pixelarticons** 像素图标库

## 项目结构

```
src/
├── components/       # UI 组件
│   ├── Header/       # 顶部状态栏（等级、XP）
│   ├── Navigation/   # 底部导航
│   ├── SpaceMap/     # 空间地图（房间/家具）
│   ├── StorageView/  # 物品仓库
│   ├── TaskBoard/    # 任务看板
│   ├── ItemForm/     # 物品表单
│   ├── QuestCard/    # 任务卡片
│   └── ...
├── hooks/            # 自定义 Hooks（游戏状态管理）
├── types/            # TypeScript 类型定义
├── utils/            # 工具函数（等级系统、存储）
├── data/             # 预设数据（房间模板）
└── styles/           # 像素风全局主题
```

## 快速开始

```bash
# 安装依赖
npm install

# 启动开发服务器
npm run dev

# 构建生产版本
npm run build
```

## 设计文档

详见 `docs/` 目录：

- `req.md` — 初始需求
- `req-final.md` — 最终需求规格（经过 19 轮精炼）
- `impl-plan.md` — 实现计划
- `wireframes.md` — 线框图设计

## License

MIT
