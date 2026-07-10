/**
 * enemy.js — 敌人 AI 层
 * =======================
 *
 * 职责：敌人状态机、Boss 技能、近战接触
 * 依赖：ND.* (state.js), ND.dist/angleTo/turnToward/isBoss (core.js)
 *
 * 敌人状态机:
 *   patrol → (发现玩家) → chase → (丢失视线) → investigate → (超时) → patrol
 *                        ↑                                          ↓
 *                        ← ← ← (重新发现) ← ← ← search ← ← ← ← ← ←
 *
 * Boss 技能:
 *   防火墙守卫 (boss):  防火墙脉冲、近身震荡、50%血量环形弹幕
 *   棱镜守卫 (bossB):   传送突袭、反弹双弹
 */

(function (ND) {
  'use strict';

  // ============================================================
  // 敌人主更新
  // ============================================================

  ND.updateEnemies = function (dt) {
    for (var e of ND.enemies) {
      if (e.dead) continue;

      // 教学模式：训练桩不执行 AI（但有视野锥用于暗杀训练）
      if (ND.tutorialMode && e.isDummy && ND.tutorialPhase < 5) {
        // 训练桩炮台仍然可以发射和转向（Phase 3+）
        if (e.type === 'turret' && ND.tutorialPhase >= 3) {
          e.cd = Math.max(0, e.cd - dt);
          e.stun = Math.max(0, e.stun - dt);
          if (e.stun > 0) continue;
          // 炮台转向玩家
          var a = ND.angleTo(e, ND.player);
          e.face += Math.atan2(Math.sin(a - e.face), Math.cos(a - e.face)) * Math.min(1, dt * 3);
          // 发射慢速弹
          if (e.fireCd > 0 && e.cd <= 0 && ND.dist(e, ND.player) < e.range) {
            ND.fireEnemy(e, 200); // 慢速弹
          }
        } else if (e.type !== 'turret') {
          // 训练桩始终面朝左侧（Math.PI = 180° = 左方向）
          e.face = Math.PI;
        }
        continue;
      }

      // 正式游戏的教程关（非教学模式）：跳过敌人 AI
      if (!ND.tutorialMode && ND.currentLevel && ND.currentLevel.kind === 'tutorial') continue;

      e.cd = Math.max(0, e.cd - dt);
      e.contactCd = Math.max(0, e.contactCd - dt);
      e.stun = Math.max(0, e.stun - dt);
      if (e.stun > 0) continue;

      // 感知玩家
      if (ND.canEnemySeePlayer(e)) {
        e.state = 'chase';
        e.lastKnown = { x: ND.player.x, y: ND.player.y };
        e.searchTime = ND.vision.searchTime;
        e.investigateTime = ND.vision.investigateTime;
      } else if (e.state === 'chase') {
        e.state = 'investigate';
        e.investigateTime = ND.vision.investigateTime;
        e.lookTarget = ND.angleTo(e, e.lastKnown);
      }

      // 状态分支
      if (e.state === 'chase') {
        chasePlayer(e, dt);
      } else if (e.state === 'investigate') {
        investigateEnemy(e, dt);
      } else if (e.state === 'search') {
        searchPlayer(e, dt);
      } else {
        patrolEnemy(e, dt);
      }

      updateBossAbilities(e, dt);
      updateEnemyMelee(e);
    }
  };

  // ============================================================
  // Boss 技能系统
  // ============================================================

  function updateBossAbilities(e, dt) {
    if (!ND.isBoss(e) || e.state !== 'chase') return;
    e.wallCd = Math.max(0, e.wallCd - dt);
    e.shockCd = Math.max(0, e.shockCd - dt);
    e.ringCd = Math.max(0, e.ringCd - dt);
    e.teleportCd = Math.max(0, e.teleportCd - dt);
    e.prismSpin += dt * 2.2;

    if (e.type === 'boss') {
      updateFirewallBoss(e);
    } else if (e.type === 'bossB') {
      updatePrismBoss(e, dt);
    }
  }

  /** 防火墙守卫技能 */
  function updateFirewallBoss(e) {
    var d = ND.dist(e, ND.player);

    // 防火墙脉冲
    if (e.wallCd <= 0 && d < 720) {
      var a = ND.angleTo(e, ND.player);
      ND.bossHazards.push({
        kind: 'wall',
        x: e.x + Math.cos(a) * 190,
        y: e.y + Math.sin(a) * 190,
        a: a, length: 430, width: 78,
        delay: 0.75, life: 1.55,
        dmg: e.dmg * 1.5, hitPlayer: false,
      });
      e.wallCd = 4.8;
    }

    // 近身震荡
    if (e.shockCd <= 0 && d < 145) {
      ND.bossHazards.push({
        kind: 'shock',
        x: e.x, y: e.y, r: 145,
        delay: 0.55, life: 1.35,
        dmg: e.meleeDmg, hitPlayer: false,
      });
      e.shockCd = 5.2;
    }

    // 50% 血量环形弹幕
    if (e.hp / e.maxHp <= 0.5 && e.ringCd <= 0) {
      fireRadialEnemy(e, 10, 300 * 1.3, e.dmg * 0.85, e.bulletSize * 0.85, e.bulletLife * 0.9);
      e.ringCd = 4.4;
    }
  }

  /** 棱镜守卫技能 */
  function updatePrismBoss(e, dt) {
    if (e.teleportWindup) {
      e.teleportWindup.delay -= dt;
      if (e.teleportWindup.delay <= 0) {
        e.x = e.teleportWindup.x;
        e.y = e.teleportWindup.y;
        e.lastKnown = { x: ND.player.x, y: ND.player.y };
        e.face = ND.angleTo(e, ND.player);
        ND.burst(e.x, e.y, '#b867ff', 26);
        ND.fireEnemy(e, 390 * 1.3);
        e.teleportWindup = null;
      }
      return;
    }

    if (e.teleportCd <= 0 && ND.dist(e, ND.player) < 760) {
      var side = Math.random() < 0.5 ? -1 : 1;
      var a = ND.player.face + (Math.PI * 0.75 * side);
      var desired = {
        x: ND.player.x + Math.cos(a) * 280,
        y: ND.player.y + Math.sin(a) * 280,
      };
      var p = ND.findSafePoint(desired, e.r, [{ x: ND.player.x, y: ND.player.y, r: ND.player.r, buffer: 150 }]);
      e.teleportWindup = { x: p.x, y: p.y, delay: 0.7 };
      ND.bossHazards.push({
        kind: 'teleport',
        x: p.x, y: p.y, r: 62,
        delay: 0.7, life: 1.1,
        dmg: 0, visualOnly: true, hitPlayer: true,
      });
      e.teleportCd = 6.2;
    }
  }

  // ============================================================
  // Boss 危险区域更新
  // ============================================================

  ND.updateBossHazards = function (dt) {
    for (var h of ND.bossHazards) {
      h.life -= dt;
      h.delay -= dt;
      if (!h.visualOnly && h.delay <= 0 && !h.hitPlayer) {
        if (bossHazardHitsPlayer(h)) {
          h.hitPlayer = true;
          ND.hurtPlayer(h.dmg);
          bossHazardImpact(h);
          if (h.kind === 'shock') {
            var a = ND.angleTo(h, ND.player);
            ND.moveEntity(ND.player, Math.cos(a) * 52, Math.sin(a) * 52);
          }
        }
      }
    }
    ND.bossHazards = ND.bossHazards.filter(function (h) { return h.life > 0; });
  };

  function bossHazardHitsPlayer(h) {
    if (h.kind === 'shock') return Math.hypot(ND.player.x - h.x, ND.player.y - h.y) < h.r + ND.player.r;
    if (h.kind === 'wall') {
      var dx = ND.player.x - h.x;
      var dy = ND.player.y - h.y;
      var ca = Math.cos(-h.a);
      var sa = Math.sin(-h.a);
      var lx = dx * ca - dy * sa;
      var ly = dx * sa + dy * ca;
      return Math.abs(lx) < h.length / 2 + ND.player.r && Math.abs(ly) < h.width / 2 + ND.player.r;
    }
    return false;
  }

  function bossHazardImpact(h) {
    var color = h.kind === 'wall' ? '#ff4d6d' : '#ffc857';
    ND.burst(ND.player.x, ND.player.y, color, h.kind === 'shock' ? 34 : 24);
    ND.particles.push({ kind: 'ring', x: ND.player.x, y: ND.player.y, r: h.kind === 'shock' ? 34 : 24, life: 0.28, color: color });
    if (h.kind === 'wall') {
      var ca = Math.cos(h.a + Math.PI / 2);
      var sa = Math.sin(h.a + Math.PI / 2);
      for (var i = -2; i <= 2; i++) {
        ND.particles.push({ kind: 'dot', x: ND.player.x + ca * i * 8, y: ND.player.y + sa * i * 8, vx: ca * i * 30, vy: sa * i * 30, life: 0.3, color: color });
      }
    }
  }

  // ============================================================
  // 敌人近战接触
  // ============================================================

  function updateEnemyMelee(e) {
    if (!['brute', 'boss', 'bossB'].includes(e.type) || e.dead || e.contactCd > 0) return;
    var range = 64 + ND.player.r;
    var d = ND.dist(e, ND.player);
    if (d < range) {
      e.contactCd = 1;
      e.face = ND.angleTo(e, ND.player);
      ND.enemySlashes.push({ x: e.x, y: e.y, a: e.face, life: 0.25, maxLife: 0.25 });
      ND.hurtPlayer(e.meleeDmg);
      ND.spawnHitSparks(ND.player.x, ND.player.y, '#ff6b3d', 5, 200);
    }
  }

  // ============================================================
  // 敌人状态机
  // ============================================================

  function patrolEnemy(e, dt) {
    var target = ND.chooseReachablePatrolTarget(e);
    var d = ND.dist(e, target);
    if (e.type === 'turret') {
      e.face += dt * 0.38;
      return;
    }
    if (d < 16) {
      e.patrolIndex = (e.patrolIndex + 1) % e.patrol.length;
      return;
    }
    var moved = ND.moveToward(e, target, e.speed * 0.55, dt, 1.45);
    if (moved.hit && !moved.moved) {
      e.patrolIndex = (e.patrolIndex + 1) % e.patrol.length;
      e.avoidLock = 0;
    }
  }

  function chasePlayer(e, dt) {
    var d = ND.dist(e, ND.player);
    var a = ND.angleTo(e, ND.player);
    if (e.type === 'turret') {
      e.face += Math.atan2(Math.sin(a - e.face), Math.cos(a - e.face)) * Math.min(1, dt * 6.3);
    } else {
      ND.turnToward(e, a, 4.05, dt);
    }
    if (e.type !== 'turret' && d > e.r + ND.player.r + 10) {
      var moved = ND.moveToward(e, ND.player, e.speed, dt, 4.32);
      ND.turnToward(e, a, 7.2, dt);
      if (!moved.moved) {
        e.state = 'investigate';
        e.investigateTime = ND.vision.investigateTime;
        e.lookTarget = ND.angleTo(e, e.lastKnown);
      }
    }
    if (e.fireCd > 0 && e.cd <= 0 && d < e.range) {
      ND.fireEnemy(e, (ND.isBoss(e) ? 390 : e.type === 'turret' ? 360 : 330) * 1.3);
    }
  }

  function investigateEnemy(e, dt) {
    e.investigateTime -= dt;
    var target = e.lastKnown || { x: e.x, y: e.y };
    var d = ND.dist(e, target);
    if (e.type === 'turret') {
      if (e.lookTarget !== undefined) ND.turnToward(e, e.lookTarget, 3.2, dt);
    } else if (d > 24) {
      var moved = ND.moveToward(e, target, e.speed * 0.75, dt, 2.6);
      if (!moved.moved && e.lookTarget !== undefined) ND.turnToward(e, e.lookTarget, 3.2, dt);
    } else if (e.lookTarget !== undefined) {
      ND.turnToward(e, e.lookTarget, 3.2, dt);
    }
    if (e.investigateTime <= 0) e.state = 'patrol';
  }

  function searchPlayer(e, dt) {
    e.searchTime -= dt;
    var dToPlayer = ND.dist(e, ND.player);
    var foundPlayer = e.type === 'turret'
      ? ND.canEnemySeePlayer(e)
      : dToPlayer <= ND.vision.searchRange && ND.hasLineOfSight(e, ND.player);
    if (foundPlayer) {
      e.state = 'chase';
      e.lastKnown = { x: ND.player.x, y: ND.player.y };
      e.searchTime = ND.vision.searchTime;
      return;
    }
    if (e.type === 'turret') {
      e.face += dt * 1.25;
    } else {
      var d = ND.dist(e, e.lastKnown);
      if (d > 26) {
        var moved = ND.moveToward(e, e.lastKnown, e.speed * 0.7, dt, 2.2);
        if (!moved.moved) {
          e.searchAngle += Math.PI / 2;
          e.face = e.searchAngle;
        }
      } else {
        e.searchAngle += dt * 1.8;
        e.face = e.searchAngle;
      }
    }
    if (e.searchTime <= 0) e.state = 'patrol';
  }

  // ============================================================
  // 敌人射击
  // ============================================================

  ND.fireEnemy = function (e, speed) {
    e.cd = e.fireCd;
    var prismWobble = e.type === 'bossB' ? Math.sin(e.prismSpin || 0) * 0.221 : 0;
    var shots = e.type === 'boss' ? [-0.22, 0, 0.22] : e.type === 'bossB' ? [-0.136 + prismWobble, 0.136 + prismWobble] : [0];
    for (var offset of shots) {
      var a = e.face + offset;
      ND.enemyBullets.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: e.bulletLife, dmg: e.dmg, r: e.bulletSize,
        color: e.type === 'bossB' ? '#b867ff' : null,
        bounce: e.type === 'bossB' ? 1 : 0,
        trail: [],
      });
    }
  };

  function fireRadialEnemy(e, count, speed, dmg, r, life) {
    var base = ND.angleTo(e, ND.player);
    for (var i = 0; i < count; i++) {
      var a = base + (i / count) * Math.PI * 2;
      ND.enemyBullets.push({
        x: e.x, y: e.y,
        vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
        life: life, dmg: dmg, r: r,
        color: '#ff4d6d', bounce: 0,
        trail: [],
      });
    }
    ND.particles.push({ kind: 'ring', x: e.x, y: e.y, r: 18, life: 0.35, color: '#ff4d6d' });
  }
})(window.ND = window.ND || {});
