/**
 * main.js — 主循环 & 输入绑定层
 * ==================================
 *
 * 职责：游戏主更新循环（update）、教程提示计时、requestAnimationFrame
 *       主循环（loop）、所有 DOM 事件监听器绑定、初始化引导
 * 依赖：ND.* (全部模块)
 *
 * 这是模块加载顺序的最后一个文件（第 11 个），执行后游戏即可运行。
 *
 * 加载顺序：
 *   core → config → profile → state → level → combat → enemy →
 *   projectile → render → ui → main
 *
 * 关键函数：
 *   update(dt)          — 每帧逻辑更新（输入→移动→战斗→视野→敌人→弹道→渲染准备）
 *   updateTutorial(dt)  — 教程关提示文字计时器
 *   loop(now)           — requestAnimationFrame 主循环入口
 *
 * 事件绑定：
 *   - window: resize / keydown / keyup / mouseup / blur / auxclick /
 *             wheel / beforeunload / popstate / dragstart / drop
 *   - canvas: mousemove / mousedown / contextmenu / dragstart / auxclick
 *   - gameWrap: selectstart / pointercancel / gesture*
 *   - UI 按钮: startGame / openStats / openMonsters / openUpgrades /
 *             restart / resultMenu / returnMenu / continueRun /
 *             requestProfileReset / cancelProfileReset / confirmProfileReset /
 *             debugPrevLevel / debugNextLevel / debugApplyLevel
 *
 * 初始化流程：
 *   resize() → setAppScreen("menu") → requestAnimationFrame(loop)
 */

(function (ND) {
  'use strict';

  // ============================================================
  // 主更新函数
  // ============================================================

  /**
   * 每帧逻辑更新
   * 执行顺序：教程 → 冷却 → 输入移动 → 蓄力 → 潜行 → 视野 →
   *           敌人 → 弹道 → Boss特效 → 粒子 → 清场检测 → 相机 → UI计时
   * @param {number} dt - 帧间隔（秒），上限 0.033
   */
  ND.update = function (dt) {
    if (ND.paused || ND.gameOver) return;

    // 教学模式：追踪移动距离
    if (ND.tutorialMode && ND.tutorialPhase === 1) {
      var moveDx = 0, moveDy = 0;
      if (ND.keys.has('w') || ND.keys.has('arrowup')) moveDy -= 1;
      if (ND.keys.has('s') || ND.keys.has('arrowdown')) moveDy += 1;
      if (ND.keys.has('a') || ND.keys.has('arrowleft')) moveDx -= 1;
      if (ND.keys.has('d') || ND.keys.has('arrowright')) moveDx += 1;
      if (moveDx || moveDy) {
        var moveLen = Math.hypot(moveDx, moveDy) || 1;
        ND.tutorialMoveDist += ND.player.speed * dt;
        if (ND.tutorialMoveDist >= 200 && !ND.tutorialChecklist.move) {
          ND.tutorialChecklist.move = true;
          ND.updateChecklistUI();
          ND.checkTutorialPhaseComplete();
        }
      }
    }

    // 教学模式 Phase 4→5 过渡：5 秒倒计时 + 每秒更新提示 + 第3秒移除训练设施
    if (ND.tutorialMode && ND.tutorialPhase === 4 && ND.tutorialPhase5Countdown > 0) {
      ND.tutorialPhase5Countdown -= dt;
      var secsLeft = Math.ceil(ND.tutorialPhase5Countdown);
      if (secsLeft !== ND.tutorialPhase5CountdownShown && secsLeft > 0) {
        ND.tutorialPhase5CountdownShown = secsLeft;
        ND.setTutorialHint('实战考核倒计时：' + secsLeft);
        ND.showToast('实战考核倒计时：' + secsLeft);
      }
      // 倒计时第3秒（secsLeft ≤ 3）时移除训练桩和炮台
      if (secsLeft <= 3 && !ND.tutorialEntitiesRemoved) {
        ND.enemies = ND.enemies.filter(function (e) { return !e.isDummy; });
        ND.tutorialDummy = null;
        ND.tutorialTurret = null;
        ND.enemyBullets = [];
        ND.tutorialEntitiesRemoved = true;
        ND.showToast('训练设施已撤除');
      }
      if (ND.tutorialPhase5Countdown <= 0) {
        ND.tutorialPhase5Countdown = 0;
        ND.tutorialPhase5CountdownShown = 0;
        ND.tutorialPhase = 5;
        ND.startTutorialPhase5();
      }
    }

    // ---- 玩家冷却递减 ----
    ND.player.meleeCd = Math.max(0, ND.player.meleeCd - dt);
    ND.player.shotCd = Math.max(0, ND.player.shotCd - dt);
    ND.player.empCd = Math.max(0, ND.player.empCd - dt);
    ND.player.dashCd = Math.max(0, ND.player.dashCd - dt);
    ND.player.invuln = Math.max(0, ND.player.invuln - dt);
    ND.upgrades.hitSpeedTimer = Math.max(0, ND.upgrades.hitSpeedTimer - dt);

    // 能量回复（蓄力中不回复）
    if (!ND.mouse.chargingShot) {
      ND.player.energy = Math.min(
        ND.player.maxEnergy,
        ND.player.energy + (7 + ND.upgrades.energyRegenBonus) * dt
      );
    }

    // ---- 输入→移动 ----
    var dx = 0, dy = 0;
    if (ND.keys.has('w') || ND.keys.has('arrowup')) dy -= 1;
    if (ND.keys.has('s') || ND.keys.has('arrowdown')) dy += 1;
    if (ND.keys.has('a') || ND.keys.has('arrowleft')) dx -= 1;
    if (ND.keys.has('d') || ND.keys.has('arrowright')) dx += 1;
    var len = Math.hypot(dx, dy) || 1;

    if (ND.player.dashTime > 0) {
      ND.player.dashTime -= dt;
      ND.moveEntity(ND.player, ND.player.vx * dt, ND.player.vy * dt);
      ND.applyDashCrash();
    } else {
      var speed = ND.player.speed * (ND.upgrades.hitSpeedTimer > 0 ? 1.2 : 1);
      ND.moveEntity(ND.player, (dx / len) * speed * dt, (dy / len) * speed * dt);
    }

    if (dx || dy) ND.player.face = Math.atan2(dy, dx);

    // 朝向鼠标（鼠标距玩家足够远时覆盖移动方向）
    var aimTarget = ND.screenToWorld(ND.mouse.x, ND.mouse.y);
    if (Math.hypot(aimTarget.x - ND.player.x, aimTarget.y - ND.player.y) > 30) {
      ND.player.face = ND.angleTo(ND.player, aimTarget);
    }

    // ---- 蓄力 & 潜行 ----
    ND.updateChargeShot(dt);
    ND.updatePlayerStealth(dt);

    // ---- 视野揭示 ----
    ND.revealMap();

    // ---- 实体更新 ----
    ND.updateEnemies(dt);
    ND.updateProjectiles(dt);
    ND.updateBossHazards(dt);
    ND.updateEffects(dt);
    ND.checkClearBonus();

    // ---- 相机跟随 ----
    ND.camera.x = ND.player.x - innerWidth / 2;
    ND.camera.y = ND.player.y - innerHeight / 2;

    // ---- Toast / Dialog 计时 ----
    if (ND.toastTimer > 0) {
      ND.toastTimer -= dt;
      if (ND.toastTimer <= 0) ND.ui.toast.classList.remove('show');
    }
    if (ND.dialogTimer > 0) {
      ND.dialogTimer -= dt;
      if (ND.dialogTimer <= 0) ND.ui.dialog.classList.remove('show');
    }
  };

  // ============================================================
  // 教学模式初始化
  // ============================================================

  /**
   * 教学模式启动时调用——设置 Phase 1 场景
   * 生成训练桩（灰色靶标，有视野锥，打不死）
   */
  ND.initTutorial = function () {
    ND.tutorialPhase = 1;
    ND.tutorialChecklist = { move: false, melee: false, shoot: false, charged: false };
    ND.tutorialAssassinated = false;
    ND.tutorialMoveDist = 0;
    ND.tutorialShootHits = 0;

    // 生成训练桩：一个 drone 变体，不会动不会攻击，但有视野锥
    var dummy = ND.enemy('drone', 760, 360, [{ x: 760, y: 360 }]);
    dummy.isDummy = true;
    dummy.color = '#888888';   // 灰色靶标
    dummy.speed = 0;
    dummy.dmg = 0;
    dummy.fireCd = 0;
    dummy.range = 0;
    dummy.face = Math.PI;      // 始终面朝左侧
    ND.enemies.push(dummy);
    ND.tutorialDummy = dummy;

    ND.ui.tutorialChecklist.style.display = 'block';
    ND.updateChecklistUI();
    ND.setTutorialHint('Phase 1：完成清单上所有基础操作');
    ND.showDialog('教学训练', '使用 WASD 移动，完成清单上的所有操作。训练桩不会还手，请放心练习。');
  };

  // ============================================================
  // requestAnimationFrame 主循环
  // ============================================================

  /**
   * 主循环入口
   * 计算 dt → update → render → 递归请求下一帧
   * @param {number} now - performance.now() 时间戳
   */
  ND.loop = function (now) {
    var dt = Math.min(0.033, (now - ND.last) / 1000);
    ND.last = now;
    ND.update(dt);
    ND.render();
    requestAnimationFrame(ND.loop);
  };

  // ============================================================
  // 事件绑定
  // ============================================================

  // ---- 窗口尺寸变化 ----
  window.addEventListener('resize', ND.resize);

  // ---- 键盘按下 ----
  window.addEventListener('keydown', function (e) {
    var k = e.key.toLowerCase();

    // 非游戏界面：仅处理 Escape（关闭弹层 / 返回菜单）
    if (ND.appScreen !== 'playing') {
      if (k === 'escape') {
        if (ND.ui.resumePrompt && ND.ui.resumePrompt.classList.contains('show')) {
          ND.closeResumePrompt();
          ND.ui.startGame.focus();
        } else if (ND.ui.confirmReset.classList.contains('show')) {
          ND.ui.confirmReset.classList.remove('show');
          ND.ui.requestProfileReset.focus();
        } else if (['stats', 'monsters', 'upgrades'].includes(ND.appScreen)) {
          ND.setAppScreen('menu');
        }
      }
      return;
    }

    ND.keys.add(k);

    // 阻止方向键 / 空格滚动页面
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();

    // 选升级界面：仅允许 Escape 退出
    if (ND.choosingUpgrade) {
      if (k === 'escape') ND.suspendRunToMenu();
      return;
    }

    // 动作映射
    if (k === ' ') ND.beginChargeAction();
    if (k === 'e') ND.emp();
    if (k === 'shift') ND.dash();
    if (k === 'f') ND.interact();
    if (k === 'escape') {
      ND.paused = !ND.paused;
      ND.showToast(ND.paused ? '已暂停' : '继续行动');
    }
  });

  // ---- 键盘释放 ----
  window.addEventListener('keyup', function (e) {
    var k = e.key.toLowerCase();
    ND.keys.delete(k);
    if (k === ' ') {
      e.preventDefault();
      ND.releaseChargeAction();
    }
  });

  // ---- 鼠标移动（更新鼠标坐标） ----
  ND.canvas.addEventListener('mousemove', function (e) {
    var rect = ND.canvas.getBoundingClientRect();
    ND.mouse.x = e.clientX - rect.left;
    ND.mouse.y = e.clientY - rect.top;
  });

  // ---- 判断事件是否发生在游戏区域内 ----
  function isInsideGame(e) {
    return e.target === ND.gameWrap || ND.gameWrap.contains(e.target);
  }

  // ---- 阻止浏览器手势（游戏区域内） ----
  function blockBrowserGesture(e) {
    if (ND.appScreen === 'playing' && isInsideGame(e)) e.preventDefault();
  }

  // ---- 鼠标按下 ----
  ND.canvas.addEventListener('mousedown', function (e) {
    if (ND.appScreen !== 'playing') return;
    if (e.button === 0 || e.button === 2) e.preventDefault();
    // 中键 / 后退 / 前进键：拦截但不触发游戏行为
    if (e.button === 1 || e.button === 3 || e.button === 4) {
      e.preventDefault();
      return;
    }
    if (e.button === 0) ND.shoot();
    if (e.button === 2) ND.mouse.right = true;
  });

  // ---- 鼠标释放（全局，处理拖出 canvas 的情况） ----
  window.addEventListener('mouseup', function (e) {
    if (ND.appScreen === 'playing' && isInsideGame(e) && (e.button === 1 || e.button === 3 || e.button === 4)) {
      e.preventDefault();
    }
    if (e.button === 2) ND.mouse.right = false;
  });

  // ---- 窗口失焦：重置鼠标状态，防止"卡住按下" ----
  window.addEventListener('blur', function () {
    ND.mouse.leftHeld = false;
    ND.mouse.down = false;
    ND.mouse.right = false;
    ND.mouse.leftHoldTime = 0;
    ND.mouse.chargingShot = false;
    ND.mouse.chargeEnergy = 0;
  });

  // ---- 辅助点击拦截 ----
  ND.canvas.addEventListener('auxclick', function (e) { e.preventDefault(); });
  window.addEventListener('auxclick', blockBrowserGesture);

  // ---- 右键菜单 & 拖拽 ----
  ND.canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  ND.canvas.addEventListener('dragstart', function (e) { e.preventDefault(); });

  // ---- gameWrap 手势拦截 ----
  ND.gameWrap.addEventListener('selectstart', blockBrowserGesture);
  ND.gameWrap.addEventListener('pointercancel', blockBrowserGesture);
  ND.gameWrap.addEventListener('gesturestart', blockBrowserGesture);
  ND.gameWrap.addEventListener('gesturechange', blockBrowserGesture);
  ND.gameWrap.addEventListener('gestureend', blockBrowserGesture);

  // ---- 全局拖拽 / 放置拦截 ----
  window.addEventListener('dragstart', blockBrowserGesture);
  window.addEventListener('drop', blockBrowserGesture);

  // ---- 滚轮（游戏区域内阻止页面滚动） ----
  window.addEventListener('wheel', function (e) {
    if (ND.appScreen === 'playing' && isInsideGame(e)) e.preventDefault();
  }, { passive: false });

  // ---- 拦截浏览器快捷键（Alt+方向键 / Ctrl+[/] / Ctrl+W / F4） ----
  window.addEventListener('keydown', function (e) {
    if (ND.appScreen !== 'playing') return;
    if (!isInsideGame(e)) return;
    var k = e.key.toLowerCase();
    if ((e.altKey && (k === 'arrowleft' || k === 'arrowright')) ||
        (e.ctrlKey && (k === '[' || k === ']'))) {
      e.preventDefault();
    }
    if ((e.ctrlKey || e.metaKey) && (k === 'w' || k === 'f4')) {
      e.preventDefault();
      ND.showToast('游戏中已拦截关闭标签页快捷键');
    }
  }, { capture: true });

  // ---- 离开页面前提示（有可续行存档时） ----
  window.addEventListener('beforeunload', function (e) {
    if (ND.hasContinuableRun()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });

  // ---- 浏览器后退拦截（游戏中阻止意外离开） ----
  window.addEventListener('popstate', function () {
    if (ND.appScreen === 'playing') {
      history.pushState({ gameGuard: true }, '', location.href);
      ND.showToast('行动中无法离开深井');
    }
  });

  // ---- UI 按钮事件 ----
  ND.ui.startGame.addEventListener('click', ND.requestStartGame);
  ND.ui.openStats.addEventListener('click', function () { ND.setAppScreen('stats'); });
  ND.ui.openMonsters.addEventListener('click', function () { ND.setAppScreen('monsters'); });
  ND.ui.openUpgrades.addEventListener('click', function () { ND.setAppScreen('upgrades'); });

  // ---- 教学训练按钮 ----
  if (ND.ui.startTutorial) ND.ui.startTutorial.addEventListener('click', ND.startTutorial);
  if (ND.ui.goToTutorial) ND.ui.goToTutorial.addEventListener('click', ND.startTutorial);
  if (ND.ui.skipTutorial) ND.ui.skipTutorial.addEventListener('click', function () {
    ND.closeTutorialPrompt();
    ND.startNewRun();
  });
  if (ND.ui.tutorialToGame) ND.ui.tutorialToGame.addEventListener('click', ND.tutorialStartGame);
  if (ND.ui.tutorialToMenu) ND.ui.tutorialToMenu.addEventListener('click', ND.tutorialReturnMenu);

  // 所有带 data-back-menu 属性的按钮 → 返回主菜单
  document.querySelectorAll('[data-back-menu]').forEach(function (button) {
    button.addEventListener('click', ND.returnToMenu);
  });

  ND.ui.restart.addEventListener('click', ND.startNewRun);
  ND.ui.resultMenu.addEventListener('click', ND.returnToMenu);

  if (ND.ui.returnMenu) ND.ui.returnMenu.addEventListener('click', ND.suspendRunToMenu);
  if (ND.ui.continueRun) ND.ui.continueRun.addEventListener('click', ND.continueRun);
  if (ND.ui.restartRun) ND.ui.restartRun.addEventListener('click', ND.startNewRun);

  if (ND.ui.cancelResumePrompt) {
    ND.ui.cancelResumePrompt.addEventListener('click', function () {
      ND.closeResumePrompt();
      ND.ui.startGame.focus();
    });
  }

  // ---- 存档重置确认流程 ----
  ND.ui.requestProfileReset.addEventListener('click', function () {
    ND.ui.confirmReset.classList.add('show');
    ND.ui.cancelProfileReset.focus();
  });

  ND.ui.cancelProfileReset.addEventListener('click', function () {
    ND.ui.confirmReset.classList.remove('show');
    ND.ui.requestProfileReset.focus();
  });

  ND.ui.confirmProfileReset.addEventListener('click', function () {
    ND.profile = ND.emptyProfile();
    try { localStorage.removeItem(ND.PROFILE_KEY); } catch (err) { /* 忽略存储限制 */ }
    ND.saveProfile();
    ND.ui.confirmReset.classList.remove('show');
    ND.renderStatsArchive();
    ND.refreshMenuArchive();
    ND.ui.requestProfileReset.focus();
  });

  // ---- 调试按钮（仅调试面板可见时生效） ----
  if (ND.ui.debugPrevLevel) ND.ui.debugPrevLevel.addEventListener('click', function () { ND.debugJumpLevel(-1); });
  if (ND.ui.debugNextLevel) ND.ui.debugNextLevel.addEventListener('click', function () { ND.debugJumpLevel(1); });
  if (ND.ui.debugApplyLevel) ND.ui.debugApplyLevel.addEventListener('click', function () { ND.debugSetPlayerLevel(ND.ui.debugPlayerLevel.value); });
  if (ND.ui.debugPlayerLevel) {
    ND.ui.debugPlayerLevel.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') ND.debugSetPlayerLevel(ND.ui.debugPlayerLevel.value);
    });
  }

  // ============================================================
  // 初始化引导
  // ============================================================

  ND.resize();
  ND.setAppScreen('menu');
  requestAnimationFrame(ND.loop);

})(window.ND = window.ND || {});
