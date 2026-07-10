# 关卡编辑器使用说明

编辑器文件：

```text
C:\projectx\cyber-dungeon-demo\level_editor.html
```

直接双击 `level_editor.html` 即可在浏览器中打开。

## 可编辑内容

编辑器支持放置和导出以下对象：

- 墙体
- 出生点
- 入口终端
- 核心芯片
- 商店
- 宝箱：green / blue / purple / gold
- 敌人：drone / brute / shield / turret / boss / bossB

## 基本操作

| 操作 | 功能 |
| --- | --- |
| 左侧选择工具 | 切换选择、墙体、敌人、宝箱等模式 |
| 墙体模式拖拽 | 绘制矩形墙体 |
| 对象模式点击 | 放置对象 |
| 选择模式点击对象 | 选中对象 |
| Delete | 删除选中对象 |
| 鼠标滚轮 | 缩放地图 |
| 鼠标右键拖拽 | 平移视图 |
| 适配画面 | 将地图缩放到当前视窗 |

## 导出格式

点击“导出 JSON”会生成如下结构：

```json
{
  "schema": "cyber-dungeon-level-v1",
  "generatedBy": "level_editor.html",
  "level": {
    "name": "自定义关卡",
    "kind": "combat",
    "w": 2400,
    "h": 1600,
    "combatStage": 2,
    "playerStart": { "x": 180, "y": 1420 },
    "terminal": { "x": 180, "y": 1420 },
    "core": { "x": 2100, "y": 160, "active": false },
    "walls": [],
    "enemies": [],
    "chests": [],
    "cover": 0
  }
}
```

## 如何接入游戏

当前游戏主文件 `index.html` 已经兼容编辑器导出的以下字段：

- `playerStart`
- `terminal`
- `core`
- `shop`
- `walls`
- `enemies`
- `chests`

接入方式：

1. 在编辑器中点击“复制代码片段”。
2. 打开 `index.html`。
3. 找到 `const levelDefs = [`。
4. 将复制出的关卡对象粘贴到数组中。
5. 保存后重新打开游戏。

如果点击“下载文件”，会保存完整 JSON 文件。该文件可以再次粘贴回编辑器右侧文本框，并点击“从文本导入”恢复编辑。

## 注意事项

- 一个关卡建议只保留一个出生点、一个终端、一个核心芯片和一个商店。
- 如果没有手动放置出生点，导出时会自动使用默认出生点。
- 如果没有手动放置终端，导出时会默认使用出生点位置。
- 如果没有手动放置核心，导出时会自动生成一个靠近右上角的核心。
- 墙体建议不要完全封死出生点到 Boss 的路线。
- 导出的敌人巡逻点目前默认只有一个点，后续可以扩展为多点巡逻编辑。
