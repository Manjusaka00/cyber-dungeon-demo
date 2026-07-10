/**
 * render.js — 渲染层
 * ===================
 *
 * 职责：所有 Canvas 2D 绘制
 * 依赖：ND.canvas/ctx (ui.js), ND.* (state.js)
 *
 * 渲染管线:
 *   render() → clearRect → camera translate → 世界绘制 → restore → 屏幕空间绘制
 *
 * 世界空间绘制（受 camera 平移）:
 *   drawFloor → drawProps → drawChests → drawProjectiles
 *   → drawEnemyVision → drawBossHazards → drawEnemies
 *   → drawAimLaser → drawPlayer → drawEffects
 *
 * 屏幕空间绘制（不随 camera 移动）:
 *   drawPlayerVisionMask → drawVignette → drawMiniMap → updateHud
 */

(function (ND) {
  'use strict';

  /** 主渲染入口 */
  ND.render = function () {
    var w = innerWidth, h = innerHeight;
    ND.ctx.clearRect(0, 0, w, h);
    if (ND.appScreen !== 'playing' && ND.appScreen !== 'result') return;
    ND.ctx.save();
    ND.ctx.translate(-ND.camera.x, -ND.camera.y);
    drawFloor();
    drawProps();
    drawChests();
    drawProjectiles();
    drawEnemyVision();
    drawBossHazards();
    drawEnemies();
    drawAimLaser();
    drawPlayer();
    drawEffects();
    ND.ctx.restore();
    drawPlayerVisionMask(w, h);
    drawVignette(w, h);
    drawMiniMap(w, h);
    updateHud();
  };

  function drawFloor() {
    var ctx = ND.ctx;
    ctx.fillStyle = '#101722';
    ctx.fillRect(0, 0, ND.world.w, ND.world.h);
    ctx.strokeStyle = 'rgba(65, 244, 255, 0.08)';
    ctx.lineWidth = 1;
    for (var x = 0; x < ND.world.w; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ND.world.h); ctx.stroke(); }
    for (var y = 0; y < ND.world.h; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(ND.world.w, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(255, 63, 208, 0.08)';
    ctx.fillRect(1320, 690, 620, 64);
    for (var wall of ND.walls) {
      var grad = ctx.createLinearGradient(wall.x, wall.y, wall.x + wall.w, wall.y + wall.h);
      grad.addColorStop(0, '#172231');
      grad.addColorStop(1, '#0b1018');
      ctx.fillStyle = grad;
      ctx.fillRect(wall.x, wall.y, wall.w, wall.h);
      ctx.strokeStyle = 'rgba(65, 244, 255, 0.18)';
      ctx.strokeRect(wall.x + 0.5, wall.y + 0.5, wall.w - 1, wall.h - 1);
    }
  }

  function drawProps() {
    var ctx = ND.ctx;
    for (var p of ND.props) {
      if (p.type === 'core' && ND.player.hasCore) continue;
      if (p.type === 'core' && !p.active && !ND.player.hasCore) continue;
      if (p.type === 'core' && !ND.canPlayerSee(p)) continue;
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.type === 'terminal') {
        ctx.fillStyle = '#0a101a'; ctx.fillRect(-28, -22, 56, 44);
        ctx.strokeStyle = p.used ? '#78ffb7' : '#41f4ff'; ctx.strokeRect(-28, -22, 56, 44);
        ctx.fillStyle = p.used ? '#78ffb7' : '#41f4ff'; ctx.fillRect(-16, -10, 32, 12);
      } else if (p.type === 'elevator') {
        ctx.strokeStyle = ND.player.hasCore ? '#78ffb7' : '#ffc857';
        ctx.lineWidth = 4; ctx.strokeRect(-38, -38, 76, 76);
        ctx.fillStyle = 'rgba(255, 200, 87, 0.08)'; ctx.fillRect(-34, -34, 68, 68);
      } else if (p.type === 'shop') {
        ctx.fillStyle = 'rgba(255, 200, 87, 0.16)';
        ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.rect(-30, -24, 60, 48); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffc857';
        ctx.font = '700 18px Segoe UI, Microsoft YaHei, sans-serif';
        ctx.textAlign = 'center'; ctx.fillText('$', 0, 7);
      } else {
        ctx.fillStyle = '#ffc857';
        ctx.shadowColor = '#ffc857'; ctx.shadowBlur = 22;
        ctx.beginPath(); ctx.moveTo(0, -22); ctx.lineTo(20, 0); ctx.lineTo(0, 22); ctx.lineTo(-20, 0); ctx.closePath(); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawChests() {
    var ctx = ND.ctx;
    for (var c of ND.chests) {
      if (!ND.canPlayerSee(c)) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      var color = ND.chestColor(c);
      ctx.fillStyle = color + '30';
      ctx.strokeStyle = color; ctx.lineWidth = 2;
      ctx.fillRect(-22, -16, 44, 32); ctx.strokeRect(-22, -16, 44, 32);
      ctx.beginPath(); ctx.moveTo(-22, -2); ctx.lineTo(22, -2); ctx.stroke();
      ctx.fillStyle = color; ctx.fillRect(-5, -6, 10, 8);
      ctx.restore();
    }
  }

  function drawPlayer() {
    var ctx = ND.ctx;
    ctx.save();
    ctx.translate(ND.player.x, ND.player.y);
    ctx.rotate(ND.player.face);
    ctx.globalAlpha = ND.player.invuln > 0 ? 0.62 : 1;
    ctx.shadowColor = '#41f4ff'; ctx.shadowBlur = 18;
    ctx.fillStyle = '#dffcff';
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(-13, 15); ctx.lineTo(-7, 0); ctx.lineTo(-13, -15); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ff3fd0'; ctx.fillRect(-8, -4, 14, 8);
    ctx.restore();

    // === 玩家近战：扫掠刀刃（从左扫到右） ===
    for (var s of ND.slashes) {
      var sMax = s.maxLife || 0.16;
      var p = 1 - (s.life / sMax);       // 0→1 进度
      var alpha = 1 - p;                  // 淡出
      var radius = 62;
      var bladeCenter = -1.0 + p * 2.0;   // 刀刃中心从 -1.0 扫到 +1.0
      var bladeHalf = 0.5;

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.a);

      // 残影：刀刃已扫过的区域
      ctx.globalAlpha = alpha * 0.12;
      ctx.strokeStyle = '#78ffb7';
      ctx.lineWidth = 6;
      ctx.shadowColor = '#78ffb7'; ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(0, 0, radius, -1.0, Math.max(-1.0, bladeCenter - bladeHalf));
      ctx.stroke();

      // 外层光晕
      ctx.globalAlpha = alpha * 0.35;
      ctx.strokeStyle = '#78ffb7';
      ctx.lineWidth = 14;
      ctx.shadowColor = '#78ffb7'; ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(0, 0, radius, bladeCenter - bladeHalf, bladeCenter + bladeHalf);
      ctx.stroke();

      // 内层亮白核心
      ctx.globalAlpha = alpha * 0.95;
      ctx.strokeStyle = '#e9fff5';
      ctx.lineWidth = 3.5;
      ctx.shadowColor = '#78ffb7'; ctx.shadowBlur = 12;
      ctx.beginPath();
      ctx.arc(0, 0, radius, bladeCenter - bladeHalf, bladeCenter + bladeHalf);
      ctx.stroke();

      ctx.restore();
    }
  }

  function drawAimLaser() {
    var ctx = ND.ctx;
    if (ND.gameOver) return;
    var chargeProgress = ND.mouse.chargingShot ? ND.clamp(ND.mouse.chargeEnergy / 60, 0, 1) : 0;
    var length = ND.playerVisionRange();
    var start = ND.player.r + 8;
    var startX = ND.player.x + Math.cos(ND.player.face) * start;
    var startY = ND.player.y + Math.sin(ND.player.face) * start;
    var endX = ND.player.x + Math.cos(ND.player.face) * length;
    var endY = ND.player.y + Math.sin(ND.player.face) * length;
    var pulse = 0.5 + Math.sin(performance.now() / 110) * 0.5;
    var sweep = performance.now() / 360;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = ND.mouse.chargingShot ? 0.11 + chargeProgress * 0.04 : 0.09;
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = ND.mouse.chargingShot ? 4 : 3;
    ctx.shadowColor = '#ff4d6d';
    ctx.shadowBlur = ND.mouse.chargingShot ? 14 : 10;
    ctx.beginPath(); ctx.moveTo(startX, startY); ctx.lineTo(endX, endY); ctx.stroke();

    ctx.globalAlpha = ND.mouse.chargingShot ? 0.48 + pulse * 0.12 : 0.38;
    ctx.strokeStyle = 'rgba(255, 205, 205, 0.95)';
    ctx.lineWidth = ND.mouse.chargingShot ? 1.4 : 0.9;
    ctx.shadowBlur = 0;
    ctx.beginPath(); ctx.moveTo(startX, startY); ctx.lineTo(endX, endY); ctx.stroke();

    if (ND.mouse.chargingShot) {
      var ringR = 34 + chargeProgress * 24 + pulse * 2;
      ctx.save();
      ctx.translate(ND.player.x, ND.player.y);
      ctx.rotate(sweep);
      ctx.globalAlpha = 0.22 + chargeProgress * 0.2;
      ctx.strokeStyle = '#ffc857'; ctx.lineWidth = 2.2;
      ctx.shadowColor = '#ffc857'; ctx.shadowBlur = 16 + chargeProgress * 12;
      ctx.beginPath(); ctx.arc(0, 0, ringR, -0.35, Math.PI * 1.38); ctx.stroke();
      ctx.globalAlpha = 0.18 + chargeProgress * 0.18;
      ctx.strokeStyle = '#ff3fd0'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(0, 0, ringR * 0.72, Math.PI * 0.68, Math.PI * 2.18); ctx.stroke();
      for (var i = 0; i < 4; i++) {
        var a = (i * Math.PI) / 2;
        var r0 = ringR + 5, r1 = ringR + 13;
        ctx.globalAlpha = 0.18 + chargeProgress * 0.24;
        ctx.strokeStyle = i % 2 ? '#ff3fd0' : '#ffc857';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); ctx.stroke();
      }
      ctx.restore();

      var reticleR = 10 + chargeProgress * 9 + pulse * 2;
      ctx.save();
      ctx.translate(endX, endY);
      ctx.rotate(ND.player.face);
      ctx.globalAlpha = 0.48 + chargeProgress * 0.28;
      ctx.strokeStyle = '#41f4ff'; ctx.lineWidth = 1.6;
      ctx.shadowColor = '#41f4ff'; ctx.shadowBlur = 14 + chargeProgress * 10;
      ctx.beginPath(); ctx.arc(0, 0, reticleR, 0.22, Math.PI * 1.78); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-reticleR - 9, 0); ctx.lineTo(-reticleR - 2, 0);
      ctx.moveTo(reticleR + 2, 0); ctx.lineTo(reticleR + 9, 0);
      ctx.moveTo(0, -reticleR - 9); ctx.lineTo(0, -reticleR - 2);
      ctx.moveTo(0, reticleR + 2); ctx.lineTo(0, reticleR + 9);
      ctx.stroke();
      ctx.globalAlpha = 0.45 + chargeProgress * 0.35;
      ctx.fillStyle = '#ffc857';
      ctx.shadowColor = '#ffc857'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(0, 0, 2.2 + chargeProgress * 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /** 绘制敌人形状（用于游戏内和小图鉴缩略图） */
  ND.drawEnemyShape = function (target, e, locked) {
    var accent = locked ? '#263241' : e.color;
    var light = locked ? '#111821' : '#e9fbff';
    target.fillStyle = locked ? '#05070b' : target.fillStyle;
    if (e.type === 'turret') {
      target.save();
      target.rotate(e.face || 0);
      target.fillStyle = locked ? '#05070b' : '#2a3142';
      target.strokeStyle = locked ? '#263241' : (e.state === 'chase' ? '#ff4d6d' : '#ffc857');
      target.lineWidth = 3;
      target.beginPath(); target.rect(-18, -18, 36, 36); target.fill(); target.stroke();
      target.fillStyle = accent; target.fillRect(4, -6, 35, 12);
      target.fillStyle = locked ? '#05070b' : '#0a101a'; target.fillRect(-9, -9, 18, 18);
      target.restore();
    } else if (e.type === 'boss') {
      target.beginPath();
      for (var i = 0; i < 6; i++) { var a = (i / 6) * Math.PI * 2; target.lineTo(Math.cos(a) * e.r, Math.sin(a) * e.r); }
      target.closePath(); target.fill();
    } else if (e.type === 'bossB') {
      target.rotate(e.face || 0);
      target.beginPath();
      for (var j = 0; j < 8; j++) { var b = (j / 8) * Math.PI * 2 + Math.PI / 8; var rr = j % 2 ? e.r * 0.72 : e.r; target.lineTo(Math.cos(b) * rr, Math.sin(b) * rr); }
      target.closePath(); target.fill();
      target.fillStyle = light; target.fillRect(2, -4, 20, 8);
    } else if (e.type === 'drone') {
      target.beginPath(); target.arc(0, 0, e.r, 0, Math.PI * 2); target.fill();
      target.rotate(e.face || 0); target.fillStyle = light; target.fillRect(4, -3, 15, 6);
    } else if (e.type === 'brute') {
      target.rotate(e.face || 0);
      target.beginPath(); target.moveTo(e.r + 5, 0); target.lineTo(0, e.r + 6); target.lineTo(-e.r - 3, 0); target.lineTo(0, -e.r - 6); target.closePath(); target.fill();
    } else if (e.type === 'shield') {
      target.rotate(e.face || 0);
      target.beginPath(); target.moveTo(e.r + 5, 0); target.lineTo(e.r * 0.2, e.r); target.lineTo(-e.r, e.r * 0.65); target.lineTo(-e.r, -e.r * 0.65); target.lineTo(e.r * 0.2, -e.r); target.closePath(); target.fill();
      target.strokeStyle = light; target.lineWidth = 4; target.beginPath(); target.arc(0, 0, e.r + 5, -0.75, 0.75); target.stroke();
    } else {
      target.beginPath(); target.arc(0, 0, e.r, 0, Math.PI * 2); target.fill();
    }
  };

  /** 绘制怪物图鉴缩略图 */
  ND.drawMonsterThumbnail = function (canvasNode, monster, locked, large) {
    if (!canvasNode) return;
    var target = canvasNode.getContext('2d');
    var width = canvasNode.width, height = canvasNode.height;
    target.clearRect(0, 0, width, height);
    target.fillStyle = locked ? 'rgba(255,255,255,0.015)' : 'rgba(65,244,255,0.025)';
    target.fillRect(0, 0, width, height);
    target.strokeStyle = locked ? 'rgba(83,97,113,0.1)' : 'rgba(65,244,255,0.08)';
    target.lineWidth = 1;
    for (var x = 0; x < width; x += 28) { target.beginPath(); target.moveTo(x, 0); target.lineTo(x, height); target.stroke(); }
    for (var y = 0; y < height; y += 28) { target.beginPath(); target.moveTo(0, y); target.lineTo(width, y); target.stroke(); }
    target.save();
    target.translate(width / 2, height / 2 + (large ? 4 : 2));
    var scale = large ? 1.7 : monster.radius > 30 ? 1.05 : 1.35;
    target.scale(scale, scale);
    target.fillStyle = locked ? '#05070b' : monster.color;
    target.shadowColor = locked ? 'transparent' : monster.color;
    target.shadowBlur = locked ? 0 : large ? 28 : 16;
    ND.drawEnemyShape(target, { type: monster.id, r: monster.radius, color: monster.color, face: 0, state: 'patrol' }, locked);
    target.restore();
  };

  function drawEnemies() {
    var ctx = ND.ctx;
    for (var e of ND.enemies) {
      if (e.dead) continue;
      if (!ND.canPlayerSee(e, e.r)) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.shadowColor = e.stun > 0 ? '#41f4ff' : e.color;
      ctx.shadowBlur = e.stun > 0 ? 26 : 12;
      ctx.fillStyle = e.stun > 0 ? '#9efbff' : e.color;
      ND.drawEnemyShape(ctx, e);
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(-e.r, -e.r - 12, e.r * 2, 5);
      ctx.fillStyle = '#78ffb7';
      ctx.fillRect(-e.r, -e.r - 12, e.r * 2 * Math.max(0, e.hp / e.maxHp), 5);
      ctx.restore();
    }
  }

  function drawEnemyVision() {
    var ctx = ND.ctx;
    for (var e of ND.enemies) {
      if (e.dead || !ND.canPlayerSee(e, 80)) continue;
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.face);
      ctx.globalAlpha = e.state === 'chase' ? 0.22 : e.state === 'search' ? 0.16 : 0.10;
      var alertVision = e.state === 'chase' || (e.type === 'turret' && e.state === 'search');
      ctx.fillStyle = alertVision ? '#ff4d6d' : '#ffc857';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, ND.enemyVisionRange(e), -ND.enemyVisionArc() / 2, ND.enemyVisionArc() / 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = alertVision ? 'rgba(255,77,109,0.42)' : 'rgba(255,200,87,0.28)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawProjectiles() {
    var ctx = ND.ctx;
    var now = performance.now();
    ctx.save();

    // === 玩家子弹：纺锤形 + 拖尾 ===
    for (var b of ND.bullets) {
      if (b.delay && b.delay > 0) continue;
      if (!ND.canPlayerSee(b, 20)) continue;
      var br = b.r || 5;
      var angle = Math.atan2(b.vy, b.vx);

      // 拖尾：渐变圆点串
      if (b.trail && b.trail.length > 1) {
        ctx.shadowBlur = 8;
        ctx.shadowColor = '#41f4ff';
        for (var ti = 0; ti < b.trail.length; ti++) {
          var tp = b.trail[ti];
          var tAlpha = (ti + 1) / b.trail.length * 0.35;
          var tR = br * (ti + 1) / b.trail.length * 0.8;
          ctx.globalAlpha = tAlpha;
          ctx.fillStyle = '#41f4ff';
          ctx.beginPath(); ctx.arc(tp.x, tp.y, tR, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 弹体：沿飞行方向拉长的纺锤形
      ctx.globalAlpha = 1;
      ctx.shadowBlur = b.charged ? 18 : 12;
      ctx.shadowColor = '#41f4ff';
      ctx.fillStyle = '#41f4ff';
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.ellipse(0, 0, br * 2.4, br, 0, 0, Math.PI * 2);
      ctx.fill();
      // 内核高亮
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#e9fbff';
      ctx.beginPath();
      ctx.ellipse(0, 0, br * 1.2, br * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 蓄力弹：旋转能量环
      if (b.charged) {
        var spin = now / 90;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(spin);
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#ffc857';
        ctx.lineWidth = 1.5;
        ctx.shadowColor = '#ffc857';
        ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(0, 0, br * 1.9, 0, Math.PI * 1.4); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 0, br * 1.9, Math.PI * 1.6, Math.PI * 1.95); ctx.stroke();
        ctx.restore();
      }
    }

    // === 敌人子弹：菱形 + 旋转 + 脉冲核心 ===
    for (var eb of ND.enemyBullets) {
      if (!ND.canPlayerSee(eb, 20)) continue;
      var er = eb.r || 6;
      var eColor = eb.color || '#ff4d6d';
      var eSpin = now / 200;
      var eAngle = Math.atan2(eb.vy, eb.vx);

      // 拖尾
      if (eb.trail && eb.trail.length > 1) {
        ctx.shadowBlur = 6;
        ctx.shadowColor = eColor;
        for (var eti = 0; eti < eb.trail.length; eti++) {
          var etp = eb.trail[eti];
          var etAlpha = (eti + 1) / eb.trail.length * 0.3;
          var etR = er * (eti + 1) / eb.trail.length * 0.7;
          ctx.globalAlpha = etAlpha;
          ctx.fillStyle = eColor;
          ctx.beginPath(); ctx.arc(etp.x, etp.y, etR, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 弹体：菱形
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 12;
      ctx.shadowColor = eColor;
      ctx.fillStyle = eColor;
      ctx.save();
      ctx.translate(eb.x, eb.y);
      ctx.rotate(eSpin);
      ctx.beginPath();
      ctx.moveTo(er, 0);
      ctx.lineTo(0, er * 0.65);
      ctx.lineTo(-er, 0);
      ctx.lineTo(0, -er * 0.65);
      ctx.closePath();
      ctx.fill();
      // 脉冲核心
      var pulse = 0.5 + Math.sin(now / 100) * 0.5;
      ctx.globalAlpha = 0.5 + pulse * 0.4;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(0, 0, er * 0.3, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    ctx.restore();
  }

  function drawBossHazards() {
    var ctx = ND.ctx;
    for (var h of ND.bossHazards) {
      if (h.kind !== 'teleport' && !ND.canPlayerSee(h, h.r || h.length || 80)) continue;
      ctx.save();
      var armed = h.delay <= 0;
      var pulse = 0.5 + Math.sin(performance.now() / 75) * 0.5;
      ctx.globalAlpha = armed ? 0.42 : 0.22 + pulse * 0.08;
      if (h.kind === 'wall') {
        ctx.translate(h.x, h.y);
        ctx.rotate(h.a);
        ctx.fillStyle = armed ? '#ff4d6d' : '#ffc857';
        ctx.strokeStyle = '#ff4d6d'; ctx.lineWidth = 2;
        ctx.fillRect(-h.length / 2, -h.width / 2, h.length, h.width);
        ctx.globalAlpha = 0.72;
        ctx.strokeRect(-h.length / 2, -h.width / 2, h.length, h.width);
      } else if (h.kind === 'shock') {
        ctx.strokeStyle = armed ? '#ff4d6d' : '#ffc857';
        ctx.fillStyle = armed ? 'rgba(255,77,109,0.18)' : 'rgba(255,200,87,0.10)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else if (h.kind === 'teleport') {
        ctx.globalAlpha = 0.34 + pulse * 0.26;
        ctx.strokeStyle = '#b867ff';
        ctx.fillStyle = 'rgba(184,103,255,0.22)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.globalAlpha = 0.74;
        ctx.beginPath(); ctx.arc(h.x, h.y, Math.max(12, h.r * (0.45 + pulse * 0.35)), 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 0.92;
        ctx.beginPath();
        ctx.moveTo(h.x - h.r * 0.7, h.y); ctx.lineTo(h.x + h.r * 0.7, h.y);
        ctx.moveTo(h.x, h.y - h.r * 0.7); ctx.lineTo(h.x, h.y + h.r * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPlayerVisionMask(w, h) {
    var ctx = ND.ctx;
    var sx = ND.player.x - ND.camera.x;
    var sy = ND.player.y - ND.camera.y;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.66)';
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, ND.playerVisionRange(), ND.player.face - ND.vision.playerArc / 2, ND.player.face + ND.vision.playerArc / 2);
    ctx.closePath();
    ctx.fill('evenodd');
    ctx.restore();

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(ND.player.face);
    ctx.strokeStyle = 'rgba(65, 244, 255, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, ND.playerVisionRange(), -ND.vision.playerArc / 2, ND.vision.playerArc / 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawMiniMap(w, h) {
    var ctx = ND.ctx;
    var mw = 248, mh = 178, pad = 12, x = 18, y = 18;
    var sx = (mw - pad * 2) / ND.world.w;
    var sy = (mh - pad * 2) / ND.world.h;
    ctx.save();
    ctx.fillStyle = 'rgba(7, 13, 22, 0.82)';
    ctx.strokeStyle = 'rgba(120, 255, 183, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.roundRect(x, y, mw, mh, 8); ctx.fill(); ctx.stroke();
    ctx.translate(x + pad, y + pad);

    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    for (var cy = 0; cy < ND.explore.rows; cy++) {
      for (var cx = 0; cx < ND.explore.cols; cx++) {
        if (!ND.explore.seen[cy * ND.explore.cols + cx]) continue;
        ctx.fillRect(cx * ND.explore.cell * sx, cy * ND.explore.cell * sy, ND.explore.cell * sx + 0.5, ND.explore.cell * sy + 0.5);
      }
    }

    ctx.fillStyle = 'rgba(65, 244, 255, 0.25)';
    for (var wall of ND.walls) {
      if (!ND.exploredAt(wall.x + wall.w / 2, wall.y + wall.h / 2)) continue;
      ctx.fillRect(wall.x * sx, wall.y * sy, wall.w * sx, wall.h * sy);
    }

    for (var c of ND.chests) {
      if (!ND.exploredAt(c.x, c.y)) continue;
      ctx.fillStyle = ND.chestColor(c);
      ctx.beginPath(); ctx.arc(c.x * sx, c.y * sy, 3.4, 0, Math.PI * 2); ctx.fill();
    }

    var core = ND.props.find(function (p) { return p.type === 'core'; });
    if (core && core.active && !ND.player.hasCore && ND.exploredAt(core.x, core.y)) {
      ctx.fillStyle = '#78ffb7';
      ctx.beginPath(); ctx.arc(core.x * sx, core.y * sy, 4, 0, Math.PI * 2); ctx.fill();
    }

    for (var e of ND.enemies) {
      if (!ND.isBoss(e) || e.dead) continue;
      ctx.save();
      ctx.translate(e.x * sx, e.y * sy);
      ctx.fillStyle = '#ff4d6d';
      ctx.strokeStyle = '#e9fbff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -5.5); ctx.lineTo(5.5, 0); ctx.lineTo(0, 5.5); ctx.lineTo(-5.5, 0);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(ND.player.x * sx, ND.player.y * sy);
    ctx.rotate(ND.player.face);
    ctx.fillStyle = '#e9fbff';
    ctx.beginPath();
    ctx.moveTo(5, 0); ctx.lineTo(-4, 3.5); ctx.lineTo(-4, -3.5);
    ctx.closePath(); ctx.fill();
    ctx.restore();

    ctx.fillStyle = 'rgba(233, 251, 255, 0.72)';
    ctx.font = '700 11px Segoe UI, Microsoft YaHei, sans-serif';
    ctx.fillText('MINIMAP', 0, -3);
    ctx.restore();
  }

  function drawEffects() {
    var ctx = ND.ctx;
    for (var p of ND.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / 0.8);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.shadowColor = p.color; ctx.shadowBlur = 22;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    for (var f of ND.floating) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, f.life);
      ctx.fillStyle = f.color;
      ctx.font = '700 14px Segoe UI, Microsoft YaHei, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }
    // === 敌人近战：径向爆裂（弧线从内向外扩张） ===
    for (var s of ND.enemySlashes) {
      if (!ND.canPlayerSee(s, 30)) continue;
      var esMax = s.maxLife || 0.2;
      var ep = 1 - (s.life / esMax);       // 0→1 进度
      var ealpha = 1 - ep;                 // 淡出
      var eradius = 38 + ep * 40;          // 38→78 向外扩张
      var earcW = 0.85 - ep * 0.25;        // 弧宽略收

      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.a);

      // 外层冲击光晕
      ctx.globalAlpha = ealpha * 0.3;
      ctx.strokeStyle = '#ff4d6d';
      ctx.lineWidth = 16;
      ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 22;
      ctx.beginPath();
      ctx.arc(0, 0, eradius, -earcW, earcW);
      ctx.stroke();

      // 内层橙黄 jagged 核心
      ctx.globalAlpha = ealpha * 0.9;
      ctx.strokeStyle = '#ffaa44';
      ctx.lineWidth = 4;
      ctx.shadowColor = '#ff6b3d'; ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.arc(0, 0, eradius, -earcW, earcW);
      ctx.stroke();

      // 弧线两端火花亮点
      if (ep < 0.5) {
        ctx.globalAlpha = ealpha;
        ctx.fillStyle = '#ffcc66';
        ctx.shadowColor = '#ff4d6d'; ctx.shadowBlur = 8;
        for (var edge = -1; edge <= 1; edge += 2) {
          var ex = Math.cos(earcW * edge) * eradius;
          var ey = Math.sin(earcW * edge) * eradius;
          ctx.beginPath();
          ctx.arc(ex, ey, 3 + (1 - ep) * 4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  function drawVignette(w, h) {
    var ctx = ND.ctx;
    var g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.18, w / 2, h / 2, Math.max(w, h) * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.62)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  function updateHud() {
    var ui = ND.ui;
    ui.hpBar.style.width = (100 * ND.player.hp / ND.player.maxHp) + '%';
    ui.energyBar.style.width = (100 * ND.player.energy / ND.player.maxEnergy) + '%';
    var need = ND.player.level >= 10 ? 1 : ND.xpNeeds[ND.player.level];
    ui.xpBar.style.width = ND.player.level >= 10 ? '100%' : (100 * ND.player.xp / need) + '%';
    ui.hpText.textContent = Math.max(0, Math.ceil(ND.player.hp)) + ' / ' + ND.player.maxHp;
    ui.energyText.textContent = Math.floor(ND.player.energy) + ' / ' + ND.player.maxEnergy;
    ui.atkText.textContent = ND.player.atk;
    ui.goldText.textContent = ND.stats.gold;
    if (ui.empText) ui.empText.textContent = ND.player.empCd > 0 ? ND.player.empCd.toFixed(1) + 's' : '就绪';
    ui.levelText.textContent = 'Lv.' + ND.player.level;
    if (ui.debugPlayerLevel && document.activeElement !== ui.debugPlayerLevel) ui.debugPlayerLevel.value = ND.player.level;
    if (ui.enemyProgress) {
      var total = ND.enemies.length;
      var defeated = ND.enemies.filter(function (e) { return e.dead; }).length;
      ui.enemyProgress.textContent = defeated + '/' + total;
    }
  }
})(window.ND = window.ND || {});
