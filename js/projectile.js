/**
 * projectile.js — 弹道与特效更新层
 * ===================================
 *
 * 职责：玩家子弹、敌人子弹、粒子、飘字、斩击的生命周期更新
 * 依赖：ND.* (state.js), ND.circleHitsRect (core.js)
 *
 * 弹道类型:
 *   玩家子弹: 直线飞行 → 命中敌人 → 穿透/爆炸/消失
 *   敌人子弹: 直线飞行 → 碰墙反弹/消失 → 命中玩家/被弹刀反弹
 *   特效: 粒子(dot/ring)、飘字、斩击轨迹
 */

(function (ND) {
  'use strict';

  /** 命中火花：在命中点生成飞溅粒子（全局函数，combat/enemy 可共用） */
  ND.spawnHitSparks = function (x, y, color, count, speed) {
    count = count || 4;
    speed = speed || 180;
    for (var i = 0; i < count; i++) {
      var a = (i / count) * Math.PI * 2 + Math.random() * 0.8;
      var s = speed * (0.6 + Math.random() * 0.6);
      ND.particles.push({
        kind: 'dot', x: x, y: y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.3, color: color,
      });
    }
  }

  /** 子弹爆炸（高爆子弹升级） */
  function explodeBullet(b, directHit) {
    ND.particles.push({ kind: 'ring', x: b.x, y: b.y, r: 6, life: 0.22, color: '#ffc857' });
    for (var e of ND.enemies) {
      if (e.dead || e === directHit || b.hitIds.has(e.id)) continue;
      if (Math.hypot(b.x - e.x, b.y - e.y) < e.r + 20) {
        b.hitIds.add(e.id);
        ND.damageEnemy(e, b.dmg * 0.65, Math.atan2(b.vy, b.vx), { playerAttack: true });
      }
    }
  }

  /**
   * 更新所有弹道
   * 玩家子弹: 延迟发射 → 追踪 → 移动 → 碰墙 → 命中敌人
   * 敌人子弹: 移动 → 碰墙反弹 → 弹刀检测 → 命中玩家
   */
  ND.updateProjectiles = function (dt) {
    // === 玩家子弹 ===
    for (var b of ND.bullets) {
      if (b.delay && b.delay > 0) {
        b.delay -= dt;
        b.x = ND.player.x + Math.cos(Math.atan2(b.vy, b.vx)) * 24;
        b.y = ND.player.y + Math.sin(Math.atan2(b.vy, b.vx)) * 24;
        continue;
      }

      // 追踪锁定
      if (ND.upgrades.homing) {
        var target = null;
        var best = Infinity;
        for (var e of ND.enemies) {
          if (e.dead || !ND.canPlayerSee(e, e.r)) continue;
          var d = Math.hypot(e.x - b.x, e.y - b.y);
          if (d < best && d < 360) { best = d; target = e; }
        }
        if (target) {
          var speed = Math.hypot(b.vx, b.vy);
          var a = Math.atan2(target.y - b.y, target.x - b.x);
          var current = Math.atan2(b.vy, b.vx);
          var turn = Math.atan2(Math.sin(a - current), Math.cos(a - current)) * 0.08;
          var next = current + turn;
          b.vx = Math.cos(next) * speed;
          b.vy = Math.sin(next) * speed;
        }
      }

      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;

      // 拖尾记录（保留最近3帧位置）
      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 4) b.trail.shift();

      // 碰墙消失
      for (var w of ND.walls) {
        if (ND.circleHitsRect({ x: b.x, y: b.y, r: b.r || 5 }, w)) { b.life = 0; break; }
      }

      // 命中敌人
      for (var e2 of ND.enemies) {
        if (!e2.dead && !b.hitIds.has(e2.id) && Math.hypot(b.x - e2.x, b.y - e2.y) < e2.r + (b.r || 5)) {
          b.hitIds.add(e2.id);
          ND.damageEnemy(e2, b.dmg, Math.atan2(b.vy, b.vx), { playerAttack: true, attackType: b.charged ? 'charged' : 'shoot' });
          // 命中火花：蓄力弹 ring+6dot，普通弹 4dot
          if (b.charged) {
            ND.particles.push({ kind: 'ring', x: b.x, y: b.y, r: 8, life: 0.3, color: '#41f4ff' });
            ND.spawnHitSparks(b.x, b.y, '#41f4ff', 6, 260);
          } else {
            ND.spawnHitSparks(b.x, b.y, '#41f4ff', 4, 180);
          }
          if (ND.upgrades.hitSpeedBuff) ND.upgrades.hitSpeedTimer = 2;
          if (b.explosive) explodeBullet(b, e2);
          if (b.pierce > 0) {
            b.pierce -= 1;
          } else {
            b.life = 0;
            break;
          }
        }
      }
    }
    ND.bullets = ND.bullets.filter(function (b) { return b.life > 0; });

    // === 敌人子弹 ===
    for (var eb of ND.enemyBullets) {
      eb.x += eb.vx * dt;
      eb.y += eb.vy * dt;
      eb.life -= dt;

      // 拖尾记录
      eb.trail.push({ x: eb.x, y: eb.y });
      if (eb.trail.length > 4) eb.trail.shift();

      // 碰墙处理（反弹或消失）
      for (var w2 of ND.walls) {
        if (!ND.circleHitsRect({ x: eb.x, y: eb.y, r: eb.r || 6 }, w2)) continue;
        if (eb.bounce > 0) {
          var prevX = eb.x - eb.vx * dt;
          var prevY = eb.y - eb.vy * dt;
          var hitX = prevX < w2.x || prevX > w2.x + w2.w;
          var hitY = prevY < w2.y || prevY > w2.y + w2.h;
          if (hitX) eb.vx *= -1;
          if (hitY || !hitX) eb.vy *= -1;
          eb.x = prevX;
          eb.y = prevY;
          eb.bounce -= 1;
          eb.color = '#e9a7ff';
        } else {
          eb.life = 0;
        }
        break;
      }

      // 弹刀子弹检测
      if (eb.deflected) {
        for (var e3 of ND.enemies) {
          if (!e3.dead && Math.hypot(eb.x - e3.x, eb.y - e3.y) < e3.r + (eb.r || 6)) {
            ND.damageEnemy(e3, eb.dmg, Math.atan2(eb.vy, eb.vx), { playerAttack: true });
            eb.life = 0;
            break;
          }
        }
        continue;
      }

      // 命中玩家
      if (Math.hypot(eb.x - ND.player.x, eb.y - ND.player.y) < ND.player.r + (eb.r || 6)) {
        ND.hurtPlayer(eb.dmg);
        ND.spawnHitSparks(eb.x, eb.y, eb.color || '#ff4d6d', 5, 200);
        eb.life = 0;
      }
    }
    ND.enemyBullets = ND.enemyBullets.filter(function (b) { return b.life > 0; });
  };

  /** 更新所有视觉特效（粒子、飘字、斩击） */
  ND.updateEffects = function (dt) {
    // 粒子
    for (var p of ND.particles) {
      p.life -= dt;
      if (p.kind === 'dot') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.94;
        p.vy *= 0.94;
      } else {
        p.r += 520 * dt;
      }
    }
    ND.particles = ND.particles.filter(function (p) { return p.life > 0; });

    // 飘字
    for (var f of ND.floating) {
      f.y -= 32 * dt;
      f.life -= dt;
    }
    ND.floating = ND.floating.filter(function (f) { return f.life > 0; });

    // 玩家斩击
    for (var s of ND.slashes) s.life -= dt;
    ND.slashes = ND.slashes.filter(function (s) { return s.life > 0; });

    // 敌人斩击
    for (var es of ND.enemySlashes) es.life -= dt;
    ND.enemySlashes = ND.enemySlashes.filter(function (s) { return s.life > 0; });
  };
})(window.ND = window.ND || {});
