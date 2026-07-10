/**
 * config.js — 静态配置层：游戏数据表
 * ====================================
 *
 * 本模块包含所有不可变的游戏设计数据：
 * - 存档键名
 * - 怪物图鉴定义
 * - 升级元数据 + 可读升级池
 * - 经验需求表
 * - 8 关关卡定义
 *
 * 注意：readableUpgradePool 中的 apply() 是运行时闭包，
 * 引用 ND.upgrades / ND.player（在 state.js 中定义）。
 * 由于 apply() 只在游戏运行时被调用，不会在加载时执行，
 * 所以跨模块引用是安全的。
 */

(function (ND) {
  'use strict';

  // ============================================================
  // 存档系统键名
  // ============================================================
  ND.PROFILE_KEY = 'neonDeepwellProfileV1';

  // ============================================================
  // 怪物图鉴（用于存档界面展示）
  // ============================================================
  ND.MONSTER_DEFS = [
    {
      id: 'drone',
      name: '巡逻无人机',
      role: '远程侦察',
      hp: 100,
      firstLevel: '教学训练',
      color: '#41f4ff',
      radius: 16,
      description:
        '沿固定路线巡逻，发现目标后保持距离发射脉冲弹。利用墙体切断视线可以让它转入调查与搜索。',
    },
    {
      id: 'brute',
      name: '突击蛮兵',
      role: '高速近战',
      hp: 150,
      firstLevel: '第一关 新手关',
      color: '#ff3fd0',
      radius: 22,
      description:
        '以高移动速度贴近目标并发动近战斩击。保持移动，用闪避拉开接触距离。',
    },
    {
      id: 'shield',
      name: '护盾单位',
      role: '中程压制',
      hp: 150,
      firstLevel: '第二关 正式关卡',
      color: '#78ffb7',
      radius: 22,
      description:
        '拥有更短但更紧迫的射程，并以正面护盾轮廓压迫走位。绕侧面或使用 EMP 创造输出窗口。',
    },
    {
      id: 'turret',
      name: '固定炮塔',
      role: '超远程火力',
      hp: 300,
      firstLevel: '第二关 正式关卡',
      color: '#ffc857',
      radius: 24,
      description:
        '无法移动，但射程和单发伤害极高。炮塔会持续扫描，EMP 对其具有额外战术价值。',
    },
    {
      id: 'boss',
      name: '防火墙守卫',
      role: '区域封锁 Boss',
      hp: 500,
      firstLevel: '第二关 正式关卡',
      color: '#ff4d6d',
      radius: 38,
      description:
        '使用三连发、防火墙脉冲和近身震荡；生命降至一半后追加环形弹幕。观察预警区域再穿越火线。',
    },
    {
      id: 'bossB',
      name: '棱镜守卫',
      role: '机动弹射 Boss',
      hp: 350,
      firstLevel: '第一关 新手关',
      color: '#b867ff',
      radius: 34,
      description:
        '发射可反弹的双弹，并在预警后传送到新位置继续射击。不要在狭窄墙角与其交换火力。',
    },
  ];

  // ============================================================
  // 升级元数据（名称 → [id, 分类]）
  // ============================================================
  ND.UPGRADE_META = {
    脉冲枪分裂: ['pulse-split', '射击'],
    穿透弹: ['piercing-round', '射击'],
    射速提升: ['rapid-fire', '射击'],
    追踪锁定: ['homing-lock', '射击'],
    脉冲强化: ['pulse-amplifier', '射击'],
    过热弹头: ['overheat-round', '射击'],
    高爆子弹: ['explosive-round', '射击'],
    EMP过载: ['emp-overload', 'EMP'],
    反炮塔协议: ['anti-turret', 'EMP'],
    低频震荡: ['low-frequency', 'EMP'],
    近战充能: ['melee-charge', '近战'],
    猎人协议: ['hunter-protocol', '近战'],
    光刃延展: ['blade-extension', '近战'],
    弹刀: ['bullet-deflect', '近战'],
    闪避增幅: ['dash-amplifier', '机动'],
    战术翻滚: ['tactical-roll', '机动'],
    加速冲撞: ['dash-crash', '机动'],
    深层扫描: ['deep-scan', '侦察'],
    视觉干扰: ['visual-disruption', '侦察'],
    回能提升: ['energy-regen', '生存'],
    生命扩容: ['life-expansion', '生存'],
    能量扩容: ['energy-expansion', '生存'],
  };

  // ============================================================
  // 可读升级池（22 项升级）
  // apply() 在运行时调用，引用 ND.upgrades / ND.player
  // ============================================================
  ND.readableUpgradePool = [
    {
      name: '脉冲枪分裂',
      desc: '一次射出三颗子弹，射程减少 50%，每次射击能量消耗 +20。',
      apply: function () {
        ND.upgrades.pulseExtraShots += 2;
        ND.upgrades.scatterBurst = true;
        ND.upgrades.bulletRangeMult = Math.max(0.3, ND.upgrades.bulletRangeMult * 0.5);
        ND.upgrades.pulseEnergyCostBonus += 20;
      },
    },
    {
      name: 'EMP过载',
      desc: 'EMP 范围 +30%，伤害 +20%，能量消耗 +10。',
      apply: function () {
        ND.upgrades.empRangeMult *= 1.3;
        ND.upgrades.empDamageMult *= 1.2;
        ND.upgrades.empCostBonus += 10;
      },
    },
    {
      name: '闪避增幅',
      desc: '闪避距离变为 2 倍。',
      apply: function () {
        ND.upgrades.dashDistanceMult *= 2;
      },
    },
    {
      name: '近战充能',
      desc: '近战命中恢复 5 能量。',
      apply: function () {
        ND.upgrades.meleeEnergyOnHit += 5;
      },
    },
    {
      name: '回能提升',
      desc: '每秒能量恢复增加 2 点。',
      apply: function () {
        ND.upgrades.energyRegenBonus += 2;
      },
    },
    {
      name: '猎人协议',
      desc: '视野外近战攻击伤害翻倍。',
      apply: function () {
        ND.upgrades.hunterProtocol = true;
      },
    },
    {
      name: '光刃延展',
      desc: '近战攻击范围 +40%。',
      apply: function () {
        ND.upgrades.meleeRangeMult *= 1.4;
      },
    },
    {
      name: '穿透弹',
      desc: '子弹可以穿透 1 个敌人。',
      apply: function () {
        ND.upgrades.bulletPierce += 1;
      },
    },
    {
      name: '射速提升',
      desc: '射击冷却缩短约 30%。',
      apply: function () {
        ND.upgrades.shotCooldownMult *= 1 / 1.3;
      },
    },
    {
      name: '追踪锁定',
      desc: '子弹会追踪视野内的敌人。',
      apply: function () {
        ND.upgrades.homing = true;
      },
    },
    {
      name: '脉冲强化',
      desc: '子弹伤害增加 20%。',
      apply: function () {
        ND.upgrades.bulletDamageMult *= 1.2;
      },
    },
    {
      name: '过热弹头',
      desc: '射击命中敌人后玩家移速 +20%，不可叠加，持续 2 秒。',
      apply: function () {
        ND.upgrades.hitSpeedBuff = true;
      },
    },
    {
      name: '反炮塔协议',
      desc: 'EMP 对炮塔效果翻倍。',
      apply: function () {
        ND.upgrades.antiTurretEmp = true;
      },
    },
    {
      name: '低频震荡',
      desc: 'EMP 额外眩晕普通敌人 2 秒，Boss 额外眩晕 1 秒。',
      apply: function () {
        ND.upgrades.lowFreqEmp = true;
      },
    },
    {
      name: '战术翻滚',
      desc: '闪避后下一次攻击伤害提高 10 点。',
      apply: function () {
        ND.upgrades.rollBonusDamage += 10;
      },
    },
    {
      name: '深层扫描',
      desc: '玩家视野距离 +20%。',
      apply: function () {
        ND.upgrades.playerVisionMult *= 1.2;
      },
    },
    {
      name: '视觉干扰',
      desc: '敌人视野角度 -10%。',
      apply: function () {
        ND.upgrades.enemyArcMult *= 0.9;
      },
    },
    {
      name: '生命扩容',
      desc: '最大生命 +25。',
      apply: function () {
        ND.player.maxHp += 25;
        ND.player.hp = Math.min(ND.player.maxHp, ND.player.hp + 25);
      },
    },
    {
      name: '能量扩容',
      desc: '最大能量 +25。',
      apply: function () {
        ND.player.maxEnergy += 25;
        ND.player.energy = Math.min(ND.player.maxEnergy, ND.player.energy + 25);
      },
    },
    {
      name: '加速冲撞',
      desc: '闪避会对碰撞的敌人造成一次近战伤害。',
      apply: function () {
        ND.upgrades.dashCrash = true;
      },
    },
    {
      name: '弹刀',
      desc: '近战可以将敌人子弹反弹。',
      apply: function () {
        ND.upgrades.bulletDeflect = true;
      },
    },
    {
      name: '高爆子弹',
      desc: '射击能量消耗 +10，命中敌人后造成半径 20 的爆炸伤害。',
      apply: function () {
        ND.upgrades.explosiveBullet = true;
        ND.upgrades.explosiveCostBonus += 10;
      },
    },
  ].map(function (upgrade) {
    var meta = ND.UPGRADE_META[upgrade.name] || [
      'upgrade-' + upgrade.name,
      '协议',
    ];
    return Object.assign({}, upgrade, { id: meta[0], category: meta[1] });
  });

  // ============================================================
  // 经验需求表（索引 = 玩家等级 - 1）
  // ============================================================
  ND.xpNeeds = [0, 40, 80, 130, 180, 230, 290, 350, 410, 480, 560];

  // ============================================================
  // 关卡定义（8 关：教学 → 新手 → 正式 → 商店 → ... → Boss）
  // ============================================================
  ND.levelDefs = [
    {
      name: '教学训练',
      kind: 'tutorial',
      w: 1200,
      h: 800,
      combatStage: 1,
      playerStart: { x: 150, y: 650 },
      terminal: { x: 150, y: 650 },
      core: { x: 1000, y: 130, active: false },
      enemies: [],
      chests: [],
      walls: [],
    },
    {
      name: '第一关 新手关',
      kind: 'combat',
      w: 2147,
      h: 1431,
      combatStage: 1,
      playerStart: { x: 170, y: 1260 },
      terminal: { x: 170, y: 1260 },
      counts: { drone: 5, brute: 2, bossB: 1 },
      chests: ['green', 'blue', 'purple'],
      cover: 4,
    },
    {
      name: '第二关 正式关卡',
      kind: 'combat',
      w: 2400,
      h: 1600,
      combatStage: 2,
      playerStart: { x: 180, y: 1420 },
      terminal: { x: 180, y: 1420 },
      counts: { drone: 5, brute: 2, shield: 2, turret: 3, boss: 1 },
      chests: ['green', 'blue', 'purple', 'green', 'gold'],
      cover: 11,
    },
    {
      name: '商店关 1',
      kind: 'shop',
      w: 1200,
      h: 960,
      combatStage: 2,
      playerStart: { x: 150, y: 810 },
      terminal: { x: 150, y: 810 },
      chests: ['green', 'blue', 'purple'],
      cover: 0,
      core: { x: 1000, y: 180, active: true },
    },
    {
      name: '第三关 双核心防线',
      kind: 'combat',
      w: 3000,
      h: 1920,
      combatStage: 3,
      playerStart: { x: 180, y: 1700 },
      terminal: { x: 180, y: 1700 },
      counts: { drone: 8, brute: 5, shield: 3, turret: 4, boss: 1, bossB: 1 },
      chests: ['green', 'green', 'blue', 'blue', 'purple', 'gold'],
      cover: 16,
    },
    {
      name: '第四关 深井环廊',
      kind: 'combat',
      w: 3840,
      h: 2500,
      combatStage: 4,
      playerStart: { x: 3640, y: 2300 },
      terminal: { x: 3640, y: 2300 },
      counts: { drone: 12, brute: 8, shield: 5, turret: 5, boss: 2 },
      chests: [
        'green',
        'green',
        'green',
        'blue',
        'blue',
        'blue',
        'purple',
        'gold',
        'gold',
      ],
      cover: 22,
    },
    {
      name: '商店关 2',
      kind: 'shop',
      w: 1200,
      h: 960,
      combatStage: 4,
      playerStart: { x: 1050, y: 810 },
      terminal: { x: 1050, y: 810 },
      chests: ['green', 'blue', 'purple'],
      cover: 0,
      core: { x: 1000, y: 180, active: true },
    },
    {
      name: '第五关 主防火墙',
      kind: 'combat',
      w: 4200,
      h: 2740,
      combatStage: 5,
      playerStart: { x: 220, y: 2500 },
      terminal: { x: 220, y: 2500 },
      counts: { drone: 12, brute: 8, shield: 5, turret: 5, boss: 1, bossB: 3 },
      chests: [
        'green',
        'green',
        'green',
        'blue',
        'blue',
        'blue',
        'purple',
        'gold',
        'gold',
      ],
      cover: 28,
    },
  ];
})(window.ND = window.ND || {});
