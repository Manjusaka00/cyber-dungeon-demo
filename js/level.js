/**
 * level.js — 关卡加载层
 * ======================
 *
 * 职责：根据 levelDefs[index] 构建关卡世界
 * 依赖：ND.levelDefs (config.js), ND.* (state.js)
 *
 * 关卡加载流程:
 *   1. 设置世界尺寸、战争迷雾网格
 *   2. 生成墙体（边界 + 掩体 + 自定义）
 *   3. 放置道具（终端、核心、商店）
 *   4. 安全区放置宝箱
 *   5. 安全区放置敌人巡逻路径
 *   6. 重置玩家位置和所有临时实体
 *   7. 显示关卡目标
 */

(function (ND) {
  'use strict';

  /** 生成边界墙体 */
  function borderWalls(w, h) {
    return [
      { x: 0, y: 0, w: w, h: 54 },
      { x: 0, y: h - 54, w: w, h: 54 },
      { x: 0, y: 0, w: 54, h: h },
      { x: w - 54, y: 0, w: 54, h: h },
    ];
  }

  /** 将比例坐标 (0~1) 缩放为世界坐标 */
  function scalePoint(level, x, y) {
    return { x: Math.round(x * level.w), y: Math.round(y * level.h) };
  }

  /** 根据锚点生成巡逻路径 */
  function makePatrol(level, x, y) {
    var p = scalePoint(level, x, y);
    return [
      p,
      { x: ND.clamp(p.x + 120, 100, level.w - 100), y: ND.clamp(p.y + 60, 100, level.h - 100) },
      { x: ND.clamp(p.x - 100, 100, level.w - 100), y: ND.clamp(p.y + 110, 100, level.h - 100) },
    ];
  }

  /** 根据数量配置生成敌人规格 */
  function makeEnemies(level, counts) {
    var specs = [];
    var slots = [
      [0.62, 0.24], [0.76, 0.24], [0.50, 0.34], [0.68, 0.38],
      [0.84, 0.40], [0.44, 0.52], [0.60, 0.56], [0.78, 0.58],
      [0.36, 0.70], [0.54, 0.74], [0.72, 0.76], [0.88, 0.72],
    ];
    var slotIndex = 0;
    var add = function (type, n) {
      for (var i = 0; i < n; i++) {
        var slot = slots[slotIndex % slots.length];
        var groupOffset = Math.floor(slotIndex / slots.length) * 0.035;
        var pairOffset = (i % 2) * 0.035;
        var x = ND.clamp(slot[0] - groupOffset + pairOffset, 0.22, 0.88);
        var y = ND.clamp(slot[1] + groupOffset + (i % 3) * 0.025, 0.18, 0.84);
        specs.push({ type: type, patrol: makePatrol(level, x, y) });
        slotIndex += 1;
      }
    };
    add('drone', counts.drone || 0);
    add('brute', counts.brute || 0);
    add('shield', counts.shield || 0);
    add('turret', counts.turret || 0);
    for (var i = 0; i < (counts.boss || 0); i++) specs.push({ type: 'boss', patrol: makePatrol(level, 0.76 - i * 0.08, 0.22 + i * 0.10) });
    for (var j = 0; j < (counts.bossB || 0); j++) specs.push({ type: 'bossB', patrol: makePatrol(level, 0.72 - j * 0.07, 0.34 + j * 0.08) });
    return specs;
  }

  /** 根据层级配置生成宝箱 */
  function makeChests(level, tiers) {
    var safeSlots = [
      [0.20, 0.76], [0.33, 0.66], [0.47, 0.78], [0.66, 0.62],
      [0.78, 0.50], [0.86, 0.36], [0.70, 0.28], [0.55, 0.22], [0.84, 0.70],
    ];
    return tiers.map(function (tier, i) {
      var nearBoss = ['purple', 'gold'].includes(tier);
      var slot = safeSlots[i % safeSlots.length];
      var x = nearBoss ? Math.max(slot[0], 0.62) : slot[0];
      var y = nearBoss ? Math.min(slot[1], 0.58) : slot[1];
      var p = scalePoint(level, ND.clamp(x, 0.14, 0.86), ND.clamp(y, 0.16, 0.82));
      return Object.assign({}, p, { r: 24, tier: tier, label: tier + ' chest' });
    });
  }

  /** 解析关卡宝箱配置（支持直接坐标和层级数组两种格式） */
  function resolveLevelChests(level) {
    if (!level.chests || !level.chests.length) return [];
    if (typeof level.chests[0] === 'object') {
      return level.chests.map(function (c) {
        return { x: c.x, y: c.y, r: c.r || 24, tier: c.tier || 'green', label: c.label || (c.tier || 'green') + ' chest' };
      });
    }
    return makeChests(level, level.chests);
  }

  /** 生成掩体墙体 */
  function simpleCover(level, density) {
    var list = [];
    var margin = 120;
    var gap = 180;
    var cols = Math.max(1, Math.ceil(Math.sqrt(density)));
    for (var i = 0; i < density; i++) {
      var vertical = i % 2 === 0;
      var col = i % cols;
      var row = Math.floor(i / cols);
      var cellW = Math.max(gap, (level.w - margin * 2) / cols);
      var rows = Math.max(1, Math.ceil(density / cols));
      var cellH = Math.max(gap, (level.h - margin * 2) / rows);
      var maxW = Math.max(90, cellW - gap);
      var maxH = Math.max(90, cellH - gap);
      var w = vertical ? 64 : Math.min(Math.round(level.w * 0.11), maxW);
      var h = vertical ? Math.min(Math.round(level.h * 0.13), maxH) : 58;
      var x = Math.round(margin + col * cellW + (cellW - w) / 2);
      var y = Math.round(margin + row * cellH + (cellH - h) / 2);
      list.push({
        x: ND.clamp(x, margin, level.w - margin - w),
        y: ND.clamp(y, margin, level.h - margin - h),
        w: w, h: h,
      });
    }
    return list;
  }

  /**
   * 加载关卡——核心关卡构建函数
   * @param {number} index - levelDefs 中的索引
   */
  ND.loadLevel = function (index) {
    ND.currentLevelIndex = index;
    ND.currentLevel = ND.levelDefs[index];
    ND.stage = ND.currentLevel.combatStage;
    ND.pendingLevelAdvance = false;
    ND.world = { w: ND.currentLevel.w, h: ND.currentLevel.h };
    ND.explore = {
      cell: 80,
      cols: Math.ceil(ND.world.w / 80),
      rows: Math.ceil(ND.world.h / 80),
      radius: 230,
      seen: new Uint8Array(Math.ceil(ND.world.w / 80) * Math.ceil(ND.world.h / 80)),
    };
    ND.walls = borderWalls(ND.world.w, ND.world.h)
      .concat(simpleCover(ND.currentLevel, ND.currentLevel.cover || 0))
      .concat(ND.currentLevel.walls || []);

    var core = ND.currentLevel.core || { x: ND.world.w - 300, y: 180, active: false };
    var terminal = ND.currentLevel.terminal || ND.currentLevel.playerStart;
    var playerStartAvoid = [{ x: terminal.x, y: terminal.y, r: ND.player.r, buffer: 120 }];

    ND.props = [
      { type: 'terminal', x: terminal.x, y: terminal.y, r: 28, used: false, name: '入口终端' },
      { type: 'core', x: core.x, y: core.y, r: 22, active: !!core.active, name: '核心芯片' },
    ];

    if (ND.currentLevel.kind === 'shop' || ND.currentLevel.shop) {
      var desiredShop = ND.currentLevel.shop || { x: Math.round(ND.world.w * 0.48), y: Math.round(ND.world.h * 0.48) };
      var shopPoint = ND.findSafePoint(
        desiredShop, 34,
        playerStartAvoid.concat(ND.props.map(function (p) { return Object.assign({}, p, { buffer: 80 }); }))
      );
      ND.props.push({ type: 'shop', x: shopPoint.x, y: shopPoint.y, r: 34, buys: 0, price: 40, name: '升级商店' });
    }

    ND.chests = ND.safeChests(
      resolveLevelChests(ND.currentLevel),
      playerStartAvoid.concat(ND.props.map(function (p) { return Object.assign({}, p, { buffer: 60 }); }))
    );

    var specs = ND.currentLevel.enemies || makeEnemies(ND.currentLevel, ND.currentLevel.counts || {});
    var enemyAvoid = playerStartAvoid
      .concat(ND.props.map(function (p) { return Object.assign({}, p, { buffer: 60 }); }))
      .concat(ND.chests.map(function (c) { return Object.assign({}, c, { buffer: 28 }); }));

    var safeSpecs = specs.map(function (spec) {
      var patrol = ND.safePatrol(spec.type, spec.patrol, enemyAvoid);
      enemyAvoid.push(Object.assign({}, patrol[0], { r: ND.enemySpawnRadius(spec.type), buffer: 22 }));
      return Object.assign({}, spec, { patrol: patrol });
    });

    ND.enemies = safeSpecs.map(function (spec) {
      return ND.enemy(spec.type, spec.patrol[0].x, spec.patrol[0].y, spec.patrol);
    });

    ND.player.x = terminal.x;
    ND.player.y = terminal.y;
    ND.player.face = 0;
    ND.player.hasCore = false;
    ND.lastBossDeath = null;
    ND.tutorialStep = 0;
    ND.tutorialTimer = 0;
    ND.tutorialArmed = ND.currentLevel.kind !== 'tutorial';

    ND.bullets = [];
    ND.enemyBullets = [];
    ND.particles = [];
    ND.floating = [];
    ND.slashes = [];
    ND.enemySlashes = [];
    ND.bossHazards = [];

    ND.revealMap();
    ND.ui.objective.innerHTML = '<b>' + ND.currentLevel.name + '</b> ' + ND.levelObjectiveText();

    // 教学模式：初始化 Phase 1（loadLevel 后敌人已清空，initTutorial 会添加训练桩）
    if (ND.tutorialMode && ND.currentLevel.kind === 'tutorial') {
      ND.initTutorial();
    } else if (ND.currentLevel.kind === 'tutorial') {
      ND.showDialog(ND.currentLevel.name, ND.levelObjectiveText());
    } else {
      ND.showDialog(ND.currentLevel.name, ND.levelObjectiveText());
    }
  };

  /** 关卡目标文本 */
  ND.levelObjectiveText = function () {
    if (!ND.currentLevel) return '';
    if (ND.currentLevel.kind === 'shop') return '购买升级或开启宝箱，拾取核心芯片进入下一关。';
    if (ND.currentLevel.kind === 'tutorial') return ND.tutorialMode ? '按提示完成训练，掌握基础操作。' : '按提示移动、闪避、攻击，击败目标取得核心芯片。';
    return '击败本关 Boss，取得核心芯片后进入下一关。';
  };

  /** Canvas 尺寸自适应（处理 DPR） */
  ND.resize = function () {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    ND.canvas.width = Math.floor(innerWidth * dpr);
    ND.canvas.height = Math.floor(innerHeight * dpr);
    ND.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ND.canvas.cssW = innerWidth;
    ND.canvas.cssH = innerHeight;
  };
})(window.ND = window.ND || {});
