/**
 * state.js — 游戏状态层：所有可变状态 + 状态依赖工具函数
 * ====================================================
 *
 * 这是模块化架构中最核心的文件。
 * 所有游戏运行时的可变状态都集中在此，其他模块通过 ND.xxx 读写。
 *
 * 设计决策：
 * 1. 状态集中管理——避免散落在各模块导致追踪困难
 * 2. 状态依赖的工具函数（如 canPlayerSee、moveEntity）也放在这里，
 *    因为它们的逻辑与状态紧密耦合
 * 3. enemy() 工厂函数在此定义，因为需要访问 ND.stage 和 ND.nextEnemyId
 *
 * 状态分类：
 *   - 世界配置：world, vision, explore, camera
 *   - 玩家状态：player, upgrades, acquiredUpgrades, stats
 *   - 实体集合：enemies, bullets, enemyBullets, particles, floating, slashes, enemySlashes, bossHazards
 *   - 关卡进度：walls, props, chests, currentLevelIndex, currentLevel, stage
 *   - 流程控制：appScreen, paused, gameOver, runActive, choosingUpgrade, ...
 *   - 输入状态：keys, mouse
 */

(function (ND) {
  'use strict';

  // ============================================================
  // 世界配置
  // ============================================================

  ND.world = { w: 2400, h: 1600 };

  ND.vision = {
    playerRange: 400,
    playerArc: (Math.PI * 110) / 180,
    enemyRange: 350,
    enemyArc: (Math.PI * 45) / 180,
    searchRange: 400,
    searchTime: 4,
    investigateTime: 4,
  };

  ND.explore = {
    cell: 80,
    cols: Math.ceil(2400 / 80),
    rows: Math.ceil(1600 / 80),
    radius: 230,
    seen: new Uint8Array(
      Math.ceil(2400 / 80) * Math.ceil(1600 / 80)
    ),
  };

  ND.camera = { x: 0, y: 0 };

  // ============================================================
  // 输入状态
  // ============================================================

  ND.keys = new Set();
  ND.mouse = {
    x: 0,
    y: 0,
    down: false,
    right: false,
    leftHeld: false,
    leftHoldTime: 0,
    chargingShot: false,
    chargeEnergy: 0,
  };

  // ============================================================
  // 流程控制标志
  // ============================================================

  ND.last = performance.now();
  ND.appScreen = 'menu';
  ND.paused = false;
  ND.gameOver = false;
  ND.resultCommitted = false;
  ND.runActive = false;
  ND.suspendedRun = false;
  ND.suspendedAt = 0;
  ND.suspendedUpgradeChoice = false;
  ND.toastTimer = 0;
  ND.dialogTimer = 0;
  ND.startTime = performance.now();
  ND.choosingUpgrade = false;
  ND.stage = 1;
  ND.currentLevelIndex = 0;
  ND.currentLevel = null;
  ND.pendingLevelAdvance = false;
  ND.tutorialStep = 0;
  ND.tutorialTimer = 0;
  ND.tutorialArmed = false;
  ND.lastBossDeath = null;

  // ============================================================
  // 教学模式状态（独立于正式游戏）
  // ============================================================

  ND.tutorialMode = false;       // 是否在教学模式中
  ND.tutorialPhase = 0;          // 当前教学阶段：0=未开始, 1=基础操作, 2=暗杀, 3=闪避, 4=EMP, 5=实战考核
  ND.tutorialChecklist = {       // Phase 1 清单完成状态（暗杀已拆为独立 Phase 2）
    move: false,
    melee: false,
    shoot: false,
    charged: false,
  };
  ND.tutorialAssassinated = false; // Phase 2：是否完成暗杀
  ND.tutorialMoveDist = 0;       // 累计移动距离（px）
  ND.tutorialShootHits = 0;      // 射击命中训练桩次数
  ND.tutorialDummy = null;       // 训练桩实体引用
  ND.tutorialTurret = null;      // Phase 2/3 炮台引用
  ND.tutorialPhase5Countdown = 0;       // Phase 4→5 过渡倒计时（秒）
  ND.tutorialPhase5CountdownShown = 0;  // 上次显示的倒计时整数秒（防重复 toast）
  ND.tutorialEntitiesRemoved = false;  // 倒计时第3秒时训练设施是否已撤除

  // ============================================================
  // 玩家状态
  // ============================================================

  ND.player = {
    x: 180,
    y: 1380,
    r: 18,
    speed: 220,
    vx: 0,
    vy: 0,
    face: 0,
    level: 1,
    xp: 0,
    totalXp: 0,
    hp: 100,
    maxHp: 100,
    energy: 100,
    maxEnergy: 100,
    atk: 20,
    meleeHeal: 5,
    meleeCd: 0,
    shotCd: 0,
    empCd: 0,
    dashCd: 0,
    dashTime: 0,
    invuln: 0,
    stealthGrace: 0,
    hasCore: false,
  };

  ND.upgrades = {
    pulseSplit: false,
    pulseExtraShots: 0,
    bulletRangeMult: 1,
    scatterBurst: false,
    empRangeMult: 1,
    empCostBonus: 0,
    dashDistanceMult: 1,
    meleeEnergyOnHit: 0,
    energyRegenBonus: 0,
    hunterProtocol: false,
    meleeRangeMult: 1,
    bulletPierce: 0,
    bulletSpeedMult: 1,
    shotCooldownMult: 1,
    homing: false,
    bulletDamageMult: 1,
    overheatStacks: 0,
    hitSpeedBuff: false,
    hitSpeedTimer: 0,
    antiTurretEmp: false,
    lowFreqEmp: false,
    rollBonusDamage: 0,
    nextAttackBonus: 0,
    playerVisionMult: 1,
    enemyArcMult: 1,
    pulseEnergyCostBonus: 0,
    empDamageMult: 1,
    dashCrash: false,
    dashHitIds: new Set(),
    bulletDeflect: false,
    explosiveBullet: false,
    explosiveCostBonus: 0,
  };

  ND.acquiredUpgrades = new Set();

  ND.stats = { kills: 0, chests: 0, gold: 0, clearedBonus: 0 };

  // ============================================================
  // 实体集合
  // ============================================================

  ND.bullets = [];
  ND.enemyBullets = [];
  ND.particles = [];
  ND.floating = [];
  ND.slashes = [];
  ND.enemySlashes = [];
  ND.bossHazards = [];

  // ============================================================
  // 默认关卡布局（第三关数据，loadLevel 会覆盖）
  // ============================================================

  ND.walls = [
    { x: 0, y: 0, w: ND.world.w, h: 54 },
    { x: 0, y: ND.world.h - 54, w: ND.world.w, h: 54 },
    { x: 0, y: 0, w: 54, h: ND.world.h },
    { x: ND.world.w - 54, y: 0, w: 54, h: ND.world.h },
    { x: 360, y: 1120, w: 72, h: 360 },
    { x: 620, y: 1180, w: 500, h: 64 },
    { x: 1320, y: 1040, w: 72, h: 360 },
    { x: 1620, y: 1120, w: 420, h: 64 },
    { x: 360, y: 740, w: 760, h: 64 },
    { x: 1320, y: 690, w: 620, h: 64 },
    { x: 900, y: 300, w: 70, h: 340 },
    { x: 1180, y: 300, w: 70, h: 340 },
    { x: 1540, y: 250, w: 64, h: 250 },
    { x: 1780, y: 250, w: 64, h: 250 },
    { x: 520, y: 920, w: 260, h: 46 },
    { x: 2100, y: 900, w: 180, h: 48 },
    { x: 1120, y: 1420, w: 280, h: 42 },
  ];

  ND.props = [
    { type: 'terminal', x: 240, y: 1260, r: 28, used: false, name: '入口终端' },
    { type: 'elevator', x: 160, y: 1460, r: 44, name: '撤离电梯' },
    { type: 'core', x: 2060, y: 260, r: 22, active: false, name: '核心芯片' },
  ];

  ND.chests = [
    { x: 520, y: 1320, r: 24, tier: 'green', label: '绿色宝箱' },
    { x: 1240, y: 1160, r: 24, tier: 'blue', label: '蓝色宝箱' },
    { x: 1880, y: 620, r: 24, tier: 'purple', label: '紫色宝箱' },
    { x: 680, y: 900, r: 24, tier: 'green', label: '绿色宝箱' },
    { x: 2180, y: 840, r: 24, tier: 'gold', label: '金色宝箱' },
  ];

  ND.nextEnemyId = 1;

  // ============================================================
  // 敌人工厂函数
  // ============================================================

  /**
   * 创建敌人实体
   * 根据 stage 进行难度缩放（HP 指数增长，攻击力线性增长）
   * @param {string} type - 敌人类型
   * @param {number} x - 初始 X
   * @param {number} y - 初始 Y
   * @param {Array} patrol - 巡逻路径点
   * @returns {Object} 敌人实体
   */
  ND.enemy = function (type, x, y, patrol) {
    var hpScale = Math.pow(1.2, ND.stage - 1);
    var atkBonus = ND.stage - 1;
    var data = {
      drone: { hp: 100 * hpScale, speed: 115, xp: 18, r: 16, dmg: 10 + atkBonus * 2, fireCd: 1.5, range: 620, bulletSize: 6, bulletLife: 2.2, color: '#41f4ff' },
      brute: { hp: 150 * hpScale, speed: 138 * 1.2, xp: 24, r: 22, dmg: 12 + atkBonus * 2, fireCd: 0, range: 0, bulletSize: 0, bulletLife: 0, color: '#ff3fd0' },
      shield: { hp: 150 * hpScale, speed: 105, xp: 26, r: 22, dmg: 10 + atkBonus * 2, fireCd: 1.5, range: 372, bulletSize: 6, bulletLife: 1.32, color: '#78ffb7' },
      turret: { hp: 300 * hpScale, speed: 0, xp: 32, r: 24, dmg: 30 + atkBonus * 5, fireCd: 3, range: 1240, bulletSize: 12, bulletLife: 4.4, color: '#ffc857' },
      boss: { hp: 500 * hpScale, speed: 138, xp: 80, r: 38, dmg: 12 + atkBonus * 5, meleeDmg: 15 + atkBonus * 5, fireCd: 1.15, range: 620, bulletSize: 7.2 * 1.2, bulletLife: 2.64, color: '#ff4d6d' },
      bossB: { hp: 350 * hpScale, speed: 126, xp: 70, r: 34, dmg: 10 + atkBonus * 5, meleeDmg: 12 + atkBonus * 5, fireCd: 1.15, range: 620, bulletSize: 6.6 * 1.2, bulletLife: 2.4, color: '#b867ff' },
    }[type];
    var route = patrol && patrol.length ? patrol : [{ x: x, y: y }];
    return {
      id: ND.nextEnemyId++,
      type: type, x: x, y: y,
      maxHp: data.hp, hp: data.hp,
      speed: data.speed, xp: data.xp, r: data.r,
      dmg: data.dmg, meleeDmg: data.meleeDmg || data.dmg,
      fireCd: data.fireCd, range: data.range,
      bulletSize: data.bulletSize, bulletLife: data.bulletLife,
      color: data.color,
      cd: 0, stun: 0, dead: false, phase: 1,
      state: 'patrol', patrol: route, patrolIndex: 0,
      face: type === 'turret' ? -Math.PI / 2 : 0,
      lookTarget: 0,
      lastKnown: { x: x, y: y },
      searchTime: 0, investigateTime: 0, searchAngle: 0,
      avoidSide: Math.random() < 0.5 ? -1 : 1,
      avoidLock: 0, contactCd: 0,
      wallCd: 1.2 + Math.random() * 1.2,
      shockCd: 2.2, ringCd: 3.6,
      teleportCd: 2.5 + Math.random() * 1.8,
      teleportWindup: null,
      prismSpin: 0,
    };
  };

  // 默认敌人布局（第三关）
  ND.enemies = [
    ND.enemy('drone', 760, 1320, [{ x: 760, y: 1320 }, { x: 920, y: 1380 }, { x: 1080, y: 1290 }, { x: 860, y: 1240 }]),
    ND.enemy('shield', 980, 1340, [{ x: 980, y: 1340 }, { x: 780, y: 1240 }, { x: 640, y: 1360 }]),
    ND.enemy('brute', 1180, 980, [{ x: 1180, y: 980 }, { x: 1260, y: 1080 }, { x: 1160, y: 1120 }, { x: 1080, y: 1010 }]),
    ND.enemy('drone', 1500, 980, [{ x: 1500, y: 980 }, { x: 1600, y: 810 }, { x: 1370, y: 820 }, { x: 1460, y: 1080 }]),
    ND.enemy('turret', 1740, 930, [{ x: 1740, y: 930 }]),
    ND.enemy('brute', 1920, 760, [{ x: 1920, y: 760 }, { x: 2070, y: 780 }, { x: 2140, y: 660 }, { x: 1980, y: 610 }]),
    ND.enemy('drone', 1980, 520, [{ x: 1980, y: 520 }, { x: 2070, y: 710 }, { x: 2200, y: 560 }]),
    ND.enemy('turret', 1450, 540, [{ x: 1450, y: 540 }]),
    ND.enemy('drone', 620, 900, [{ x: 620, y: 900 }, { x: 820, y: 880 }, { x: 760, y: 1020 }]),
    ND.enemy('shield', 2140, 870, [{ x: 2140, y: 870 }, { x: 2220, y: 820 }, { x: 2200, y: 1080 }, { x: 2060, y: 1060 }]),
    ND.enemy('turret', 1110, 1380, [{ x: 1110, y: 1380 }]),
    ND.enemy('boss', 2080, 360, [{ x: 2080, y: 360 }, { x: 1970, y: 280 }, { x: 2130, y: 500 }]),
  ];

  // ============================================================
  // 状态依赖工具函数
  // ============================================================

  /** 屏幕坐标 → 世界坐标 */
  ND.screenToWorld = function (x, y) {
    return { x: x + ND.camera.x, y: y + ND.camera.y };
  };

  /** 玩家视野距离（受升级影响） */
  ND.playerVisionRange = function () {
    return ND.vision.playerRange * ND.upgrades.playerVisionMult;
  };

  /** 敌人视野张角（受升级影响） */
  ND.enemyVisionArc = function () {
    return ND.vision.enemyArc * ND.upgrades.enemyArcMult;
  };

  /** 敌人视野距离（炮塔和 Boss 更远，蛮兵更近） */
  ND.enemyVisionRange = function (e) {
    var base = ND.vision.enemyRange + (e.type === 'turret' || ND.isBoss(e) ? 100 : 0);
    return e.type === 'brute' ? base * 0.8 : base;
  };

  /**
   * 视线检测——两点间是否有墙阻挡
   * 通过步进采样实现，步长 18px
   */
  ND.hasLineOfSight = function (a, b) {
    var d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
    var steps = Math.ceil(d / 18);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, r: 2 };
      for (var w of ND.walls) {
        if (ND.circleHitsRect(p, w)) return false;
      }
    }
    return true;
  };

  /** 巡逻路径可达性检测 */
  ND.hasPatrolPath = function (e, target) {
    var d = Math.max(1, Math.hypot(target.x - e.x, target.y - e.y));
    var steps = Math.ceil(d / 16);
    for (var i = 1; i < steps; i++) {
      var t = i / steps;
      var p = { x: e.x + (target.x - e.x) * t, y: e.y + (target.y - e.y) * t, r: e.r * 0.75 };
      for (var w of ND.walls) {
        if (ND.circleHitsRect(p, w)) return false;
      }
    }
    return true;
  };

  /** 选择可达的巡逻目标点 */
  ND.chooseReachablePatrolTarget = function (e) {
    for (var i = 0; i < e.patrol.length; i++) {
      var idx = (e.patrolIndex + i) % e.patrol.length;
      var target = e.patrol[idx];
      if (ND.dist(e, target) < 16 || ND.hasPatrolPath(e, target)) {
        e.patrolIndex = idx;
        return target;
      }
    }
    return e.patrol[e.patrolIndex];
  };

  /** 玩家是否能看到目标（距离 + 视野锥 + 视线） */
  ND.canPlayerSee = function (obj, extraRange) {
    if (extraRange === undefined) extraRange = 0;
    if (ND.dist(ND.player, obj) < 46) return true;
    return (
      ND.pointInCone(ND.player, obj, ND.player.face, ND.vision.playerArc, ND.playerVisionRange() + extraRange) &&
      ND.hasLineOfSight(ND.player, obj)
    );
  };

  /** 敌人是否能看到玩家 */
  ND.canEnemySeePlayer = function (e) {
    return (
      ND.pointInCone(e, ND.player, e.face, ND.enemyVisionArc(), ND.enemyVisionRange(e)) &&
      ND.hasLineOfSight(e, ND.player)
    );
  };

  /** 玩家是否对所有敌人隐身 */
  ND.isPlayerHiddenFromAllEnemies = function () {
    return !ND.enemies.some(function (e) {
      return !e.dead && ND.canEnemySeePlayer(e);
    });
  };

  /** 揭索地图（标记已探索区域） */
  ND.revealMap = function () {
    var minX = ND.clamp(Math.floor((ND.player.x - ND.explore.radius) / ND.explore.cell), 0, ND.explore.cols - 1);
    var maxX = ND.clamp(Math.floor((ND.player.x + ND.explore.radius) / ND.explore.cell), 0, ND.explore.cols - 1);
    var minY = ND.clamp(Math.floor((ND.player.y - ND.explore.radius) / ND.explore.cell), 0, ND.explore.rows - 1);
    var maxY = ND.clamp(Math.floor((ND.player.y + ND.explore.radius) / ND.explore.cell), 0, ND.explore.rows - 1);
    for (var y = minY; y <= maxY; y++) {
      for (var x = minX; x <= maxX; x++) {
        var cx = x * ND.explore.cell + ND.explore.cell / 2;
        var cy = y * ND.explore.cell + ND.explore.cell / 2;
        if (Math.hypot(cx - ND.player.x, cy - ND.player.y) <= ND.explore.radius) {
          ND.explore.seen[y * ND.explore.cols + x] = 1;
        }
      }
    }
  };

  /** 指定坐标是否已被探索 */
  ND.exploredAt = function (x, y) {
    var cx = Math.floor(x / ND.explore.cell);
    var cy = Math.floor(y / ND.explore.cell);
    if (cx < 0 || cy < 0 || cx >= ND.explore.cols || cy >= ND.explore.rows) return false;
    return !!ND.explore.seen[cy * ND.explore.cols + cx];
  };

  /** 宝箱颜色映射 */
  ND.chestColor = function (c) {
    return {
      green: '#78ffb7',
      blue: '#41f4ff',
      purple: '#b867ff',
      gold: '#ffc857',
    }[c.tier] || '#ffc857';
  };

  // ============================================================
  // 实体移动与碰撞
  // ============================================================

  /**
   * 实体移动 + 墙体碰撞检测
   * X/Y 轴分离检测，允许沿墙滑动
   * @returns {{hitX:boolean, hitY:boolean, hit:boolean}}
   */
  ND.moveEntity = function (e, dx, dy) {
    var hitX = false;
    var hitY = false;
    e.x += dx;
    for (var w of ND.walls) {
      if (ND.circleHitsRect(e, w)) {
        e.x -= dx;
        hitX = true;
        break;
      }
    }
    e.y += dy;
    for (var w of ND.walls) {
      if (ND.circleHitsRect(e, w)) {
        e.y -= dy;
        hitY = true;
        break;
      }
    }
    var oldX = e.x;
    var oldY = e.y;
    e.x = ND.clamp(e.x, 70 + e.r, ND.world.w - 70 - e.r);
    e.y = ND.clamp(e.y, 70 + e.r, ND.world.h - 70 - e.r);
    return {
      hitX: hitX || oldX !== e.x,
      hitY: hitY || oldY !== e.y,
      hit: hitX || hitY || oldX !== e.x || oldY !== e.y,
    };
  };

  /**
   * 朝目标移动 + 避障寻路
   * 当正面被阻挡时，尝试侧向偏移角度绕行
   * @param {Object} e - 移动实体
   * @param {{x:number,y:number}} target - 目标点
   * @param {number} speed - 移动速度
   * @param {number} dt - 帧时间
   * @param {number} turnSpeed - 转向速度（默认 4）
   */
  ND.moveToward = function (e, target, speed, dt, turnSpeed) {
    if (turnSpeed === undefined) turnSpeed = 4;
    var base = ND.angleTo(e, target);
    e.avoidLock = Math.max(0, (e.avoidLock || 0) - dt);
    var side = e.avoidSide || 1;
    var attempts =
      e.avoidLock > 0
        ? [0.45 * side, 0.85 * side, 1.25 * side, -0.65 * side, -1.1 * side, Math.PI]
        : [0, 0.35 * side, -0.35 * side, 0.7 * side, -0.7 * side, 1.15 * side, -1.15 * side, Math.PI];
    for (var offset of attempts) {
      var a = base + offset;
      var before = { x: e.x, y: e.y };
      var moved = ND.moveEntity(e, Math.cos(a) * speed * dt, Math.sin(a) * speed * dt);
      var travelled = Math.hypot(e.x - before.x, e.y - before.y);
      if (!moved.hit || travelled > 0.8) {
        ND.turnToward(e, a, turnSpeed, dt);
        if (moved.hit || Math.abs(offset) > 0.01) {
          e.avoidSide = Math.sign(offset) || side;
          e.avoidLock = 0.45;
        }
        return { hit: moved.hit, moved: travelled > 0.8, angle: a };
      }
    }
    e.avoidSide = -side;
    e.avoidLock = 0.55;
    ND.turnToward(e, base + (e.avoidSide * Math.PI) / 2, turnSpeed, dt);
    return { hit: true, moved: false, angle: e.face };
  };

  // ============================================================
  // 安全区检测（用于敌人/宝箱放置）
  // ============================================================

  ND.isCircleClearAt = function (point, radius, avoid) {
    if (!avoid) avoid = [];
    var c = { x: point.x, y: point.y, r: radius };
    if (point.x < 70 + radius || point.x > ND.world.w - 70 - radius || point.y < 70 + radius || point.y > ND.world.h - 70 - radius) return false;
    for (var w of ND.walls) {
      if (ND.circleHitsRect(c, w)) return false;
    }
    for (var item of avoid) {
      var buffer = item.buffer || 18;
      if (Math.hypot(point.x - item.x, point.y - item.y) < radius + (item.r || 0) + buffer) return false;
    }
    return true;
  };

  ND.findSafePoint = function (desired, radius, avoid) {
    if (!avoid) avoid = [];
    var start = {
      x: ND.clamp(desired.x, 70 + radius, ND.world.w - 70 - radius),
      y: ND.clamp(desired.y, 70 + radius, ND.world.h - 70 - radius),
    };
    if (ND.isCircleClearAt(start, radius, avoid)) return start;
    var steps = [36, 72, 112, 156, 210, 280, 360, 460];
    for (var step of steps) {
      for (var i = 0; i < 16; i++) {
        var a = (Math.PI * 2 * i) / 16;
        var p = {
          x: ND.clamp(start.x + Math.cos(a) * step, 70 + radius, ND.world.w - 70 - radius),
          y: ND.clamp(start.y + Math.sin(a) * step, 70 + radius, ND.world.h - 70 - radius),
        };
        if (ND.isCircleClearAt(p, radius, avoid)) return p;
      }
    }
    return start;
  };

  ND.safePatrol = function (type, patrol, avoid) {
    var radius = ND.enemySpawnRadius(type);
    var safe = [];
    for (var point of patrol) {
      var p = ND.findSafePoint(point, radius, avoid.concat(safe.map(function (x) { return Object.assign({}, x, { r: radius, buffer: 16 }); })));
      safe.push(p);
    }
    return safe;
  };

  ND.safeChests = function (list, avoid) {
    if (!avoid) avoid = [];
    var placed = [];
    for (var c of list) {
      var p = ND.findSafePoint(c, c.r || 24, avoid.concat(placed.map(function (x) { return Object.assign({}, x, { r: x.r || 24, buffer: 28 }); })));
      placed.push(Object.assign({}, c, { x: p.x, y: p.y }));
    }
    return placed;
  };

  // ============================================================
  // 通用辅助函数
  // ============================================================

  /** 粒子爆发效果 */
  ND.burst = function (x, y, color, n) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = 40 + Math.random() * 190;
      ND.particles.push({
        kind: 'dot',
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0.35 + Math.random() * 0.45,
        color: color,
      });
    }
  };

  /** 时间格式化（秒 → HH:MM:SS 或 MM:SS） */
  ND.formatDuration = function (seconds, empty) {
    if (empty === undefined) empty = '--:--';
    if (seconds === null || seconds === undefined) return empty;
    var value = Math.max(0, Math.floor(seconds));
    var hours = Math.floor(value / 3600);
    var minutes = Math.floor((value % 3600) / 60);
    var secs = value % 60;
    return hours > 0
      ? String(hours).padStart(2, '0') + ':' + String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0')
      : String(minutes).padStart(2, '0') + ':' + String(secs).padStart(2, '0');
  };
})(window.ND = window.ND || {});
