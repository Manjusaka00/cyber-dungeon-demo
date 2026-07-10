/**
 * combat.js — 战斗系统层
 * =======================
 *
 * 职责：玩家攻击、敌人受伤、技能释放、升级系统、交互
 * 依赖：ND.* (state.js), ND.clamp/dist/angleTo (core.js)
 *
 * 战斗操作映射:
 *   鼠标左键短按 → 近战斩击 (melee)
 *   鼠标左键长按 → 蓄力射击 (fireChargedShot)
 *   空格键      → 近战/蓄力（同鼠标左键）
 *   E 键        → EMP 脉冲 (emp)
 *   Shift 键    → 战术闪避 (dash)
 *   F 键        → 交互 (interact)
 *
 * 伤害计算链:
 *   基础攻击力 → 升级倍率 → 暗杀倍率 → 护盾减伤 → 最终伤害
 */

(function (ND) {
  'use strict';

  // ============================================================
  // 伤害计算
  // ============================================================

  /**
   * 计算玩家对敌人的实际伤害（含暗杀倍率）
   * 视野外攻击享受 1.5x / 2x 倍率
   */
  var lastHitWasStealth = false;

  function playerAttackDamage(e, amount) {
    lastHitWasStealth = false;
    if (ND.player.stealthGrace > 0 || ND.canEnemySeePlayer(e)) return amount;
    lastHitWasStealth = true;
    var mult = ND.upgrades.hunterProtocol ? 2 : 1.5;
    ND.floating.push({ x: e.x, y: e.y - e.r - 42, text: '暗杀', life: 0.7, color: '#78ffb7' });
    return amount * mult;
  }

  /** 更新玩家隐身状态（5 秒未被看见进入暗杀模式） */
  ND.updatePlayerStealth = function (dt) {
    if (ND.isPlayerHiddenFromAllEnemies()) {
      ND.player.stealthGrace = Math.max(0, ND.player.stealthGrace - dt);
    } else {
      ND.player.stealthGrace = 5;
    }
  };

  /**
   * 对敌人造成伤害
   * @param {Object} e - 敌人
   * @param {number} amount - 伤害值
   * @param {number|null} knockAngle - 击退方向
   * @param {Object} opts - { playerAttack: boolean }
   */
  ND.damageEnemy = function (e, amount, knockAngle, opts) {
    if (e.dead) return;
    if (!knockAngle) knockAngle = null;
    if (!opts) opts = {};
    if (opts.playerAttack) amount = playerAttackDamage(e, amount);

    // 护盾正面减伤
    if (e.type === 'shield' && knockAngle !== null && ND.angleDelta(e.face, knockAngle + Math.PI) < 0.95) {
      amount *= 0.5;
      ND.floating.push({ x: e.x, y: e.y - e.r - 26, text: '护盾', life: 0.55, color: '#78ffb7' });
    }

    // 击退触发警觉
    if (knockAngle !== null) {
      e.lastKnown = {
        x: e.x - Math.cos(knockAngle) * Math.min(ND.vision.searchRange, 220),
        y: e.y - Math.sin(knockAngle) * Math.min(ND.vision.searchRange, 220),
      };
      if (e.type === 'turret') {
        e.state = 'search';
        e.searchTime = ND.vision.searchTime;
        e.searchAngle = e.face;
      } else {
        e.lookTarget = knockAngle + Math.PI;
        e.state = 'investigate';
        e.investigateTime = ND.vision.investigateTime;
        e.searchTime = ND.vision.searchTime;
        e.searchAngle = e.lookTarget;
      }
    }

    e.hp -= amount;
    ND.floating.push({ x: e.x, y: e.y - e.r - 12, text: '-' + Math.round(amount), life: 0.75, color: '#e9fbff' });
    ND.burst(e.x, e.y, e.color, 10);

    // 教学模式 Phase 1 清单追踪（暗杀已拆为 Phase 2）
    if (ND.tutorialMode && ND.tutorialPhase === 1 && e.isDummy && opts.playerAttack) {
      if (opts.attackType === 'melee') ND.tutorialChecklist.melee = true;
      if (opts.attackType === 'shoot') {
        ND.tutorialShootHits += 1;
        if (ND.tutorialShootHits >= 3) ND.tutorialChecklist.shoot = true;
      }
      if (opts.attackType === 'charged') ND.tutorialChecklist.charged = true;
      ND.updateChecklistUI();
      ND.checkTutorialPhaseComplete();
    }

    // 教学模式 Phase 2：暗杀命中训练桩
    if (ND.tutorialMode && ND.tutorialPhase === 2 && e.isDummy && opts.playerAttack && lastHitWasStealth) {
      ND.tutorialAssassinated = true;
      ND.updateChecklistUI();
      ND.tutorialPhase = 3;
      ND.startTutorialPhase3();
    }

    // 教学模式 Phase 4：EMP 命中炮台 → 启动 5 秒倒计时（防止重复触发）
    if (ND.tutorialMode && ND.tutorialPhase === 4 && ND.tutorialPhase5Countdown === 0
        && e === ND.tutorialTurret && opts.playerAttack) {
      ND.tutorialPhase5Countdown = 5;
      ND.tutorialPhase5CountdownShown = 5;
      ND.setTutorialHint('实战考核即将开始... 5');
      ND.showDialog('实战考核即将开始', 'EMP 已瘫痪炮台！5 秒后进入实战考核，请做好准备。');
      ND.showToast('实战考核倒计时：5');
    }

    if (knockAngle !== null && e.type !== 'turret') {
      ND.moveEntity(e, Math.cos(knockAngle) * 14, Math.sin(knockAngle) * 14);
    }

    // 死亡处理
    if (e.hp <= 0) {
      // 教学模式 Phase 1-4：训练桩和炮台不会真正死亡
      if (ND.tutorialMode && ND.tutorialPhase < 5 && e.isDummy) {
        e.hp = e.maxHp;
        ND.burst(e.x, e.y, e.color, 8);
        return;
      }
      e.dead = true;

      // 教学模式击杀不计入统计
      if (!ND.tutorialMode) {
        ND.stats.kills += 1;
        ND.profile.totals.kills += 1;
        ND.profile.enemyKills[e.type] = (ND.profile.enemyKills[e.type] || 0) + 1;
        ND.saveProfile();
      }
      ND.player.hp = Math.min(ND.player.maxHp, ND.player.hp + 10);

      if (ND.isBoss(e)) {
        ND.lastBossDeath = { x: e.x, y: e.y };
        ND.checkBossClear();
      }

      // 教学模式 Phase 5：击杀 drone 后激活核心
      if (ND.tutorialMode && ND.tutorialPhase === 5) {
        var core = ND.props.find(function (p) { return p.type === 'core'; });
        if (core) core.active = true;
        ND.setTutorialHint('按 F 拾取核心芯片，完成教学训练');
        ND.showDialog('核心芯片', '训练目标已清除！核心芯片已暴露，靠近后按 F 拾取完成教学训练。');
      } else if (!ND.tutorialMode && ND.currentLevel && ND.currentLevel.kind === 'tutorial') {
        // 兼容：非教学模式下的教程关（不应发生，但防御性处理）
        var core2 = ND.props.find(function (p) { return p.type === 'core'; });
        if (core2) core2.active = true;
        ND.showDialog('核心芯片', '训练目标已清除，拾取核心芯片进入下一关。');
      }

      if (!ND.tutorialMode) {
        ND.addGold(
          e.type === 'boss' ? 120 : e.type === 'turret' ? 32 : e.type === 'brute' ? 28 : 18,
          e.type === 'boss' ? '击败防火墙守卫' : '击败敌人',
          e.x, e.y
        );
        ND.addXp(e.xp, e.type === 'boss' ? '击败防火墙守卫' : '击败敌人');
      }
      ND.burst(e.x, e.y, e.color, e.type === 'boss' ? 70 : 24);
    }
  };

  /** 玩家受伤 */
  ND.hurtPlayer = function (amount) {
    if (ND.player.invuln > 0 || ND.gameOver) return;
    // 教学模式不致死，最低保留 1 HP
    if (ND.tutorialMode) {
      amount = Math.min(amount, ND.player.hp - 1);
      if (amount <= 0) return;
    }
    ND.player.hp -= amount;
    ND.player.invuln = 0.45;
    ND.burst(ND.player.x, ND.player.y, '#ff4d6d', 18);
    if (ND.player.hp <= 0) ND.endGame(false);
  };

  /** 检查 Boss 全灭 → 激活核心 */
  ND.checkBossClear = function () {
    if (!ND.currentLevel || ND.currentLevel.kind === 'shop') return;
    var bosses = ND.enemies.filter(ND.isBoss);
    if (!bosses.length || bosses.some(function (e) { return !e.dead; })) return;
    var core = ND.props.find(function (p) { return p.type === 'core'; });
    if (core && !core.active) {
      if (ND.lastBossDeath) {
        core.x = ND.clamp(ND.lastBossDeath.x, 48, ND.world.w - 48);
        core.y = ND.clamp(ND.lastBossDeath.y, 48, ND.world.h - 48);
      }
      core.active = true;
      ND.offerUpgrade('关卡通过');
      ND.showDialog('核心解锁', 'Boss 已全部击败，核心芯片已暴露。拾取后进入下一关。');
    }
  };

  /** 检查全清奖励 */
  ND.checkClearBonus = function () {
    if (!ND.currentLevel || ND.currentLevel.kind === 'tutorial' || ND.currentLevel.kind === 'shop' || ND.currentLevel.clearBonusGiven) return;
    if (ND.enemies.length && ND.enemies.every(function (e) { return e.dead; })) {
      ND.currentLevel.clearBonusGiven = true;
      ND.stats.clearedBonus += 1;
      ND.addGold(40, '清场奖励', ND.player.x, ND.player.y);
    }
  };

  // ============================================================
  // 玩家攻击
  // ============================================================

  /** 近战斩击 */
  ND.melee = function () {
    if (ND.player.meleeCd > 0 || ND.paused || ND.gameOver) return;
    ND.player.meleeCd = 0.42;
    var target = ND.screenToWorld(ND.mouse.x, ND.mouse.y);
    ND.player.face = ND.angleTo(ND.player, target);
    ND.slashes.push({ x: ND.player.x, y: ND.player.y, a: ND.player.face, life: 0.2, maxLife: 0.2 });

    var hit = false;
    var bonus = ND.upgrades.nextAttackBonus;
    ND.upgrades.nextAttackBonus = 0;

    for (var e of ND.enemies) {
      if (e.dead) continue;
      var d = ND.dist(ND.player, e);
      var da = Math.abs(Math.atan2(Math.sin(ND.angleTo(ND.player, e) - ND.player.face), Math.cos(ND.angleTo(ND.player, e) - ND.player.face)));
      if (d < 78 * ND.upgrades.meleeRangeMult + e.r && da < 1.15) {
        ND.damageEnemy(e, ND.player.atk + bonus, ND.player.face, { playerAttack: true, attackType: 'melee' });
        ND.spawnHitSparks(e.x, e.y, '#78ffb7', 5, 220);
        ND.particles.push({ kind: 'ring', x: e.x, y: e.y, r: 10, life: 0.25, color: '#78ffb7' });
        hit = true;
      }
    }

    if (hit && ND.upgrades.meleeEnergyOnHit) {
      ND.player.energy = Math.min(ND.player.maxEnergy, ND.player.energy + ND.upgrades.meleeEnergyOnHit);
    }
    if (ND.upgrades.bulletDeflect) deflectEnemyBullets();
    if (hit) ND.player.hp = Math.min(ND.player.maxHp, ND.player.hp + ND.player.meleeHeal);
  };

  /** 弹刀——将近战范围内的敌人子弹反弹 */
  function deflectEnemyBullets() {
    for (var b of ND.enemyBullets) {
      var d = Math.hypot(b.x - ND.player.x, b.y - ND.player.y);
      var da = Math.abs(Math.atan2(Math.sin(ND.angleTo(ND.player, b) - ND.player.face), Math.cos(ND.angleTo(ND.player, b) - ND.player.face)));
      if (d < 96 && da < 1.15) {
        var speed = Math.max(360, Math.hypot(b.vx, b.vy));
        b.vx = Math.cos(ND.player.face) * speed;
        b.vy = Math.sin(ND.player.face) * speed;
        b.dmg = ND.player.atk * 0.7;
        b.r = b.r || 6;
        b.life = Math.max(b.life, 1.2);
        b.deflected = true;
        ND.burst(b.x, b.y, '#78ffb7', 8);
      }
    }
  }

  /** 射击 */
  ND.shoot = function () {
    var cost = 10 + ND.upgrades.pulseEnergyCostBonus + ND.upgrades.explosiveCostBonus;
    if (ND.player.shotCd > 0 || ND.player.energy < cost || ND.paused || ND.gameOver) return;
    ND.player.energy -= cost;
    ND.player.shotCd = 0.75 * ND.upgrades.shotCooldownMult;
    var target = ND.screenToWorld(ND.mouse.x, ND.mouse.y);
    var a = ND.angleTo(ND.player, target);
    ND.player.face = a;
    firePlayerShot(a, 0, 0);
    if (ND.upgrades.pulseExtraShots > 0) {
      for (var i = 0; i < ND.upgrades.pulseExtraShots; i++) {
        var offset = ND.upgrades.scatterBurst ? (i - (ND.upgrades.pulseExtraShots - 1) / 2) * 0.16 : 0;
        var delay = ND.upgrades.scatterBurst ? 0 : (0.5 * (i + 1)) / ND.upgrades.pulseExtraShots;
        firePlayerShot(a + offset, delay, 0);
      }
    }
  };

  function firePlayerShot(a, delay, bonusDamage, options) {
    if (!delay) delay = 0;
    if (!bonusDamage) bonusDamage = 0;
    if (!options) options = {};
    var heat = ND.upgrades.overheatStacks;
    var speed = 620 * 1.3 * ND.upgrades.bulletSpeedMult;
    var life = (options.charged ? 1 : 0.8) * ND.upgrades.bulletRangeMult;
    var dmg = (ND.player.atk * 0.8 + ND.upgrades.nextAttackBonus + heat * 2 + bonusDamage) * ND.upgrades.bulletDamageMult;
    ND.upgrades.nextAttackBonus = 0;
    ND.bullets.push({
      x: ND.player.x + Math.cos(a) * 24,
      y: ND.player.y + Math.sin(a) * 24,
      vx: Math.cos(a) * speed,
      vy: Math.sin(a) * speed,
      life: life, delay: delay, dmg: dmg,
      r: options.charged ? 8 : 5,
      pierce: ND.upgrades.bulletPierce,
      hitIds: new Set(),
      explosive: ND.upgrades.explosiveBullet,
      charged: !!options.charged,
      trail: [],
    });
  }

  /** 蓄力射击 */
  ND.fireChargedShot = function () {
    if (ND.mouse.chargeEnergy <= 0 || ND.player.shotCd > 0 || ND.paused || ND.gameOver) return;
    var target = ND.screenToWorld(ND.mouse.x, ND.mouse.y);
    var a = ND.angleTo(ND.player, target);
    var bonus = Math.floor(ND.mouse.chargeEnergy / 12) * 6;
    ND.player.face = a;
    ND.player.shotCd = 0.55 * ND.upgrades.shotCooldownMult;
    firePlayerShot(a, 0, bonus, { charged: true });
    ND.particles.push({ kind: 'ring', x: ND.player.x, y: ND.player.y, r: 18, life: 0.34, color: '#ffc857' });
    ND.burst(ND.player.x + Math.cos(a) * 28, ND.player.y + Math.sin(a) * 28, '#ffc857', 18);
  };

  /** 更新蓄力状态 */
  ND.updateChargeShot = function (dt) {
    if (!ND.mouse.leftHeld || ND.paused || ND.gameOver) return;
    ND.mouse.leftHoldTime += dt;
    if (!ND.mouse.chargingShot && ND.mouse.leftHoldTime >= 0.22) {
      ND.mouse.chargingShot = true;
      ND.mouse.chargeEnergy = 0;
    }
    if (!ND.mouse.chargingShot || ND.mouse.chargeEnergy >= 60 || ND.player.energy <= 0) return;
    var consume = Math.min(20 * dt, 60 - ND.mouse.chargeEnergy, ND.player.energy);
    ND.player.energy -= consume;
    ND.mouse.chargeEnergy += consume;
    if (Math.floor(ND.mouse.chargeEnergy / 12) !== Math.floor((ND.mouse.chargeEnergy - consume) / 12)) {
      ND.particles.push({ kind: 'ring', x: ND.player.x, y: ND.player.y, r: 12 + ND.mouse.chargeEnergy * 0.45, life: 0.18, color: '#ffc857' });
    }
  };

  // ============================================================
  // 输入→动作映射
  // ============================================================

  ND.beginChargeAction = function () {
    if (ND.mouse.leftHeld || ND.paused || ND.gameOver || ND.choosingUpgrade) return;
    ND.mouse.leftHeld = true;
    ND.mouse.leftHoldTime = 0;
    ND.mouse.chargingShot = false;
    ND.mouse.chargeEnergy = 0;
  };

  ND.releaseChargeAction = function () {
    if (!ND.mouse.leftHeld) return;
    if (ND.mouse.chargingShot) {
      ND.fireChargedShot();
    } else if (ND.mouse.leftHoldTime < 0.22) {
      ND.melee();
    }
    ND.mouse.leftHeld = false;
    ND.mouse.down = false;
    ND.mouse.leftHoldTime = 0;
    ND.mouse.chargingShot = false;
    ND.mouse.chargeEnergy = 0;
  };

  // ============================================================
  // 技能
  // ============================================================

  /** EMP 脉冲——范围眩晕 + 伤害 */
  ND.emp = function () {
    var cost = 25 + ND.upgrades.empCostBonus;
    if (ND.player.empCd > 0 || ND.player.energy < cost || ND.paused || ND.gameOver) return;
    ND.player.energy -= cost;
    ND.player.empCd = 6;
    ND.burst(ND.player.x, ND.player.y, '#41f4ff', 58);
    var empRange = 210 * ND.upgrades.empRangeMult;
    ND.particles.push({ kind: 'ring', x: ND.player.x, y: ND.player.y, r: 20, life: 0.45, color: '#41f4ff' });
    for (var e of ND.enemies) {
      if (!e.dead && ND.dist(ND.player, e) < empRange) {
        var stun = 2.2 + (ND.upgrades.lowFreqEmp ? (ND.isBoss(e) ? 1 : 2) : 0);
        if (e.type === 'turret' && ND.upgrades.antiTurretEmp) stun *= 2;
        e.stun = stun;
        ND.damageEnemy(e, ND.player.atk * ND.upgrades.empDamageMult * (e.type === 'turret' && ND.upgrades.antiTurretEmp ? 2 : 1), ND.angleTo(ND.player, e), { playerAttack: true });
      }
    }
  };

  /** 战术闪避 */
  ND.dash = function () {
    if (ND.player.dashCd > 0 || ND.player.energy < 10 || ND.paused || ND.gameOver) return;
    var dx = 0, dy = 0;
    if (ND.keys.has('w') || ND.keys.has('arrowup')) dy -= 1;
    if (ND.keys.has('s') || ND.keys.has('arrowdown')) dy += 1;
    if (ND.keys.has('a') || ND.keys.has('arrowleft')) dx -= 1;
    if (ND.keys.has('d') || ND.keys.has('arrowright')) dx += 1;
    if (!dx && !dy) {
      var target = ND.screenToWorld(ND.mouse.x, ND.mouse.y);
      dx = Math.cos(ND.angleTo(ND.player, target));
      dy = Math.sin(ND.angleTo(ND.player, target));
    }
    var len = Math.hypot(dx, dy) || 1;
    ND.player.vx = (dx / len) * 650 * ND.upgrades.dashDistanceMult;
    ND.player.vy = (dy / len) * 650 * ND.upgrades.dashDistanceMult;
    ND.player.energy -= 10;
    ND.player.dashCd = 0.8;
    ND.player.dashTime = 0.16;
    ND.player.invuln = 0.22;
    ND.upgrades.dashHitIds.clear();
    ND.upgrades.nextAttackBonus += ND.upgrades.rollBonusDamage;
    ND.burst(ND.player.x, ND.player.y, '#78ffb7', 16);

    // 教学模式 Phase 3：按 Shift 闪避即完成
    if (ND.tutorialMode && ND.tutorialPhase === 3) {
      ND.tutorialPhase = 4;
      ND.startTutorialPhase4();
    }
  };

  /** 闪避冲撞伤害 */
  ND.applyDashCrash = function () {
    if (!ND.upgrades.dashCrash) return;
    for (var e of ND.enemies) {
      if (e.dead || ND.upgrades.dashHitIds.has(e.id)) continue;
      if (Math.hypot(ND.player.x - e.x, ND.player.y - e.y) < ND.player.r + e.r + 8) {
        ND.upgrades.dashHitIds.add(e.id);
        ND.damageEnemy(e, ND.player.atk, ND.angleTo(ND.player, e), { playerAttack: true });
      }
    }
  };

  // ============================================================
  // 交互
  // ============================================================

  ND.interact = function () {
    if (ND.paused || ND.gameOver) return;
    for (var p of ND.props) {
      if (ND.dist(ND.player, p) < p.r + 48) {
        if (p.type === 'shop') { ND.buyShopUpgrade(p); return; }
        if (p.type === 'terminal') {
          p.used = true;
          ND.showDialog('入口终端', '任务写入：穿过维护通道，击败防火墙守卫，取得核心芯片后返回电梯。');
          ND.ui.objective.innerHTML = '<b>任务</b> 击败防火墙守卫，回收核心芯片。';
          return;
        }
        if (p.type === 'core' && p.active && !ND.player.hasCore) {
          ND.player.hasCore = true;
          p.active = false;
          if (ND.tutorialMode) {
            ND.showTutorialComplete();
          } else {
            ND.advanceLevel();
          }
          return;
        }
        if (p.type === 'elevator') {
          if (ND.player.hasCore) {
            ND.addGold(80, '完成撤离目标');
            ND.addXp(80, '完成撤离目标');
            ND.endGame(true);
          } else {
            ND.showDialog('电梯门禁', '缺少核心芯片。深井不会放你空手离开。');
          }
          return;
        }
      }
    }
    for (var c of ND.chests) {
      if (ND.dist(ND.player, c) < c.r + 44) { ND.openChest(c); return; }
    }
  };

  ND.openChest = function (c) {
    ND.stats.chests += 1;
    ND.profile.totals.chests += 1;
    ND.saveProfile();
    if (c.tier === 'green') {
      ND.addGold(20, c.label, c.x, c.y);
      ND.addXp(20, c.label);
    } else if (c.tier === 'blue') {
      ND.player.hp = ND.player.maxHp;
      ND.showToast('蓝色宝箱：生命已恢复');
    } else if (c.tier === 'purple') {
      ND.player.maxHp += 10;
      ND.player.maxEnergy += 10;
      ND.player.hp = Math.min(ND.player.maxHp, ND.player.hp + 10);
      ND.player.energy = Math.min(ND.player.maxEnergy, ND.player.energy + 10);
      ND.player.atk += 3;
      ND.showToast('紫色宝箱：生命上限 +10，能量上限 +10，攻击 +3');
    } else if (c.tier === 'gold') {
      ND.offerUpgrade('金色宝箱');
    }
    ND.burst(c.x, c.y, ND.chestColor(c), 28);
    ND.chests = ND.chests.filter(function (item) { return item !== c; });
  };

  ND.buyShopUpgrade = function (shop) {
    if (ND.stats.gold < shop.price) {
      ND.showToast('金币不足：需要 ' + shop.price);
      return;
    }
    ND.stats.gold -= shop.price;
    shop.buys += 1;
    shop.price += 40;
    ND.offerUpgrade('商店升级');
  };

  // ============================================================
  // 关卡推进
  // ============================================================

  ND.advanceLevel = function () {
    if (ND.pendingLevelAdvance) return;
    ND.pendingLevelAdvance = true;
    if (ND.currentLevelIndex >= ND.levelDefs.length - 1) {
      ND.endGame(true);
      return;
    }
    ND.showToast('核心芯片已取得，进入下一关');
    setTimeout(function () { ND.loadLevel(ND.currentLevelIndex + 1); }, 700);
  };

  // ============================================================
  // 经验 / 金币 / 升级
  // ============================================================

  ND.addXp = function (amount, reason) {
    ND.player.xp += amount;
    ND.player.totalXp += amount;
    ND.floating.push({ x: ND.player.x, y: ND.player.y - 44, text: '+' + amount + ' 经验', life: 1.1, color: '#ffc857' });
    if (reason) ND.showToast(reason + '：获得 ' + amount + ' 经验');
    while (ND.player.level < 10 && ND.player.xp >= ND.xpNeeds[ND.player.level]) {
      ND.player.xp -= ND.xpNeeds[ND.player.level];
      levelUp();
    }
  };

  ND.addGold = function (amount, reason, x, y) {
    if (x === undefined) x = ND.player.x;
    if (y === undefined) y = ND.player.y;
    ND.stats.gold += amount;
    if (amount > 0) {
      ND.profile.totals.goldEarned += Math.floor(amount);
      ND.saveProfile();
    }
    ND.floating.push({ x: x, y: y - 62, text: '+' + amount + ' 金币', life: 1.1, color: '#ffc857' });
    if (reason) ND.showToast(reason + '：获得 ' + amount + ' 金币');
  };

  function levelUp() {
    ND.player.level += 1;
    ND.player.maxHp += 20;
    ND.player.maxEnergy += 20;
    ND.player.atk += 4;
    ND.player.meleeHeal += 1;
    ND.upgrades.energyRegenBonus += 1;
    ND.profile.records.highestLevel = Math.max(ND.profile.records.highestLevel, ND.player.level);
    ND.saveProfile();
    ND.player.hp = ND.player.maxHp;
    ND.player.energy = ND.player.maxEnergy;
    ND.burst(ND.player.x, ND.player.y, '#ffc857', 38);
    ND.showToast('升级到 Lv.' + ND.player.level + '：生命 +20，能量 +20，攻击 +4，近战回血 +1，回能 +1');
  }

  ND.offerUpgrade = function (source) {
    if (ND.gameOver || ND.choosingUpgrade) return;
    ND.choosingUpgrade = true;
    ND.paused = true;
    ND.ui.upgradeTitle.textContent = source + '：选择一项升级';
    ND.ui.upgradeChoices.innerHTML = '';
    var available = ND.readableUpgradePool.filter(function (upgrade) {
      return !ND.acquiredUpgrades.has(upgrade.name);
    });
    var choices = available.sort(function () { return Math.random() - 0.5; }).slice(0, 3);
    if (!choices.length) {
      ND.choosingUpgrade = false;
      ND.paused = false;
      ND.showToast('升级已全部获得');
      return;
    }
    for (var upgrade of choices) {
      var card = document.createElement('button');
      card.className = 'upgradeCard';
      card.innerHTML = '<strong>' + upgrade.name + '</strong><span>' + upgrade.desc + '</span>';
      card.addEventListener('click', function (u) {
        return function () { chooseUpgrade(u); };
      }(upgrade));
      ND.ui.upgradeChoices.appendChild(card);
    }
    ND.ui.upgradeScreen.classList.add('show');
  };

  function chooseUpgrade(upgrade) {
    ND.acquiredUpgrades.add(upgrade.name);
    upgrade.apply();
    ND.profile.upgradeAcquisitions[upgrade.id] = (ND.profile.upgradeAcquisitions[upgrade.id] || 0) + 1;
    ND.saveProfile();
    ND.choosingUpgrade = false;
    ND.paused = false;
    ND.ui.upgradeScreen.classList.remove('show');
    ND.showToast('已获得升级：' + upgrade.name);
  }

  // ============================================================
  // 教学阶段管理
  // ============================================================

  /** 检查 Phase 1 清单是否全部完成 */
  ND.checkTutorialPhaseComplete = function () {
    var c = ND.tutorialChecklist;
    if (c.move && c.melee && c.shoot && c.charged) {
      ND.tutorialPhase = 2;
      ND.startTutorialPhase2();
    }
  };

  /** 启动 Phase 2：暗杀训练 */
  ND.startTutorialPhase2 = function () {
    ND.updateChecklistUI();
    ND.showDialog('暗杀训练', '训练桩面朝左侧，视野锥指向左方。离开敌人视野5秒后从视野外攻击获得增伤。');
    ND.showToast('Phase 2：从视野锥外攻击训练桩');
  };

  /** 启动 Phase 3：生成炮台，提示闪避 */
  ND.startTutorialPhase3 = function () {
    ND.ui.tutorialChecklist.style.display = 'none';
    // 生成一个炮台，伤害极低（5HP），发射慢速弹
    var turretPos = { x: 900, y: 300 };
    var turret = ND.enemy('turret', turretPos.x, turretPos.y, [turretPos]);
    turret.dmg = 5;        // 极低伤害
    turret.fireCd = 2.5;   // 慢速发射
    turret.bulletLife = 3;
    turret.isDummy = true;  // 不会真正死亡
    ND.enemies.push(turret);
    ND.tutorialTurret = turret;
    ND.setTutorialHint('Phase 3：按 Shift 闪避躲避子弹');
    ND.showDialog('闪避训练', '炮台已激活！按 Shift 闪避躲避子弹，体验无敌帧效果。');
    ND.showToast('Phase 3：按 Shift 闪避');
  };

  /** 启动 Phase 4：提示使用 EMP */
  ND.startTutorialPhase4 = function () {
    ND.setTutorialHint('Phase 4：按E使用EMP使敌人瘫痪');
    ND.showDialog('EMP 训练', '闪避成功！现在按 E 释放 EMP 脉冲，瘫痪炮台。');
    ND.showToast('Phase 4：按 E 释放 EMP');
  };

  /** 启动 Phase 5：生成真正的 drone（训练设施已在倒计时第3秒撤除） */
  ND.startTutorialPhase5 = function () {
    // 安全兜底：如果倒计时第3秒未移除（边界情况），在此清除
    if (!ND.tutorialEntitiesRemoved) {
      ND.enemies = ND.enemies.filter(function (e) { return !e.isDummy; });
      ND.tutorialDummy = null;
      ND.tutorialTurret = null;
      ND.enemyBullets = [];
      ND.tutorialEntitiesRemoved = true;
    }

    // 生成一个真正的 drone
    var drone = ND.enemy('drone', 760, 360, [{ x: 760, y: 360 }, { x: 900, y: 300 }, { x: 620, y: 400 }]);
    ND.enemies.push(drone);

    ND.setTutorialHint('Phase 5：消灭敌人并拾取核心芯片');
    ND.showDialog('实战考核', '训练目标已部署！消灭敌人并拾取核心芯片完成训练。');
    ND.showToast('Phase 5：击杀敌人，拾取核心');
  };

  // ============================================================
  // 调试功能
  // ============================================================

  ND.debugJumpLevel = function (delta) {
    if (ND.choosingUpgrade) {
      ND.choosingUpgrade = false;
      ND.ui.upgradeScreen.classList.remove('show');
    }
    ND.paused = false;
    ND.gameOver = false;
    ND.ui.endScreen.classList.remove('show');
    // 非教学模式跳过教程关（index 0）
    var minIndex = ND.tutorialMode ? 0 : 1;
    var next = ND.clamp(ND.currentLevelIndex + delta, minIndex, ND.levelDefs.length - 1);
    if (next === ND.currentLevelIndex) {
      ND.showToast(delta > 0 ? '已经是最后一关' : '已经是第一关');
      return;
    }
    ND.player.hasCore = false;
    ND.loadLevel(next);
    ND.showToast('测试跳关：第 ' + next + ' 关');
  };

  ND.debugSetPlayerLevel = function (value) {
    var nextLevel = ND.clamp(Math.floor(Number(value) || 1), 1, 10);
    var oldLevelBonus = Math.max(0, ND.player.level - 1);
    var nextLevelBonus = nextLevel - 1;
    var extraHp = ND.player.maxHp - (100 + oldLevelBonus * 20);
    var extraEnergy = ND.player.maxEnergy - (100 + oldLevelBonus * 20);
    var extraAtk = ND.player.atk - (20 + oldLevelBonus * 4);
    var extraHeal = ND.player.meleeHeal - (5 + oldLevelBonus);
    var nonLevelRegen = Math.max(0, ND.upgrades.energyRegenBonus - oldLevelBonus);
    ND.player.level = nextLevel;
    ND.player.xp = 0;
    ND.player.maxHp = 100 + nextLevelBonus * 20 + extraHp;
    ND.player.maxEnergy = 100 + nextLevelBonus * 20 + extraEnergy;
    ND.player.atk = 20 + nextLevelBonus * 4 + extraAtk;
    ND.player.meleeHeal = 5 + nextLevelBonus + extraHeal;
    ND.upgrades.energyRegenBonus = nonLevelRegen + nextLevelBonus;
    ND.player.hp = ND.player.maxHp;
    ND.player.energy = ND.player.maxEnergy;
    ND.profile.records.highestLevel = Math.max(ND.profile.records.highestLevel, ND.player.level);
    ND.saveProfile();
    if (ND.ui.debugPlayerLevel) ND.ui.debugPlayerLevel.value = ND.player.level;
    ND.burst(ND.player.x, ND.player.y, '#ffc857', 30);
    ND.showToast('测试设定：玩家等级 Lv.' + ND.player.level);
  };
})(window.ND = window.ND || {});
