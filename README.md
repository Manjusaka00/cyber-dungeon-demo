# 霓虹深井 Neon Deepwell

一款赛博朋克风格的 2D 俯视角动作潜行游戏，基于 Canvas 原生开发，无需服务器，打开即玩。

## 在线试玩

👉 [点击开始游戏](https://manjusaka00.github.io/cyber-dungeon-demo/)

## 游戏特色

- **5阶段行为驱动教学**：从基础操作到实战考核，逐步掌握移动、近战、射击、蓄力、暗杀、闪避、EMP
- **8关流程**：逐级递进的关卡设计，包含 Boss 战
- **22项升级**：技能树系统，自定义你的战斗风格
- **暗杀系统**：脱离敌人视野5秒后从背后攻击获得1.5倍伤害
- **EMP 脉冲**：瘫痪敌人电子设备，创造战术窗口
- **关卡编辑器**：内置关卡编辑器，自定义你的关卡

## 技术架构

- 纯 Canvas 渲染，零依赖
- 模块化架构：11个 JS 模块 + 全局命名空间 `ND`
- 支持 `file://` 直接打开（无需本地服务器）
- localStorage 存档系统

## 操作方式

| 操作 | 按键 |
|---|---|
| 移动 | WASD |
| 近战攻击 | 鼠标左键 |
| 射击 | 鼠标右键 |
| 蓄力射击 | 长按右键 |
| 闪避 | Shift |
| EMP 脉冲 | E |
| 拾取/交互 | F |

## 项目结构

```
cyber-dungeon-demo/
├── index.html          # 游戏主页面
├── level_editor.html   # 关卡编辑器
├── js/
│   ├── core.js         # 核心工具函数
│   ├── config.js       # 全局配置
│   ├── profile.js      # 存档系统
│   ├── state.js        # 游戏状态
│   ├── level.js        # 关卡系统
│   ├── combat.js       # 战斗系统
│   ├── enemy.js        # 敌人AI
│   ├── projectile.js   # 弹药系统
│   ├── render.js       # 渲染引擎
│   ├── ui.js           # UI系统
│   └── main.js         # 主循环
└── assets/             # 精灵图资源
```

## License

MIT
