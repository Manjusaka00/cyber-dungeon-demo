/**
 * ui.js — UI 管理层
 * ==================
 *
 * 职责：DOM 引用、界面切换、存档展示、游戏流程控制
 * 依赖：ND.* (state.js/config.js/profile.js)
 *
 * 界面状态:
 *   menu → stats / monsters / upgrades（档案浏览）
 *   menu → playing（游戏进行中）
 *   playing → result（游戏结束）
 *   playing → menu（暂停/退出）
 *
 * 关键函数:
 *   setAppScreen(screen) — 界面切换总入口
 *   startNewRun()        — 开始新游戏
 *   continueRun()        — 继续上次游戏
 *   suspendRunToMenu()   — 暂停返回菜单
 *   endGame(win)         — 游戏结束结算
 */

(function (ND) {
  'use strict';

  // ============================================================
  // DOM 引用初始化
  // ============================================================

  ND.canvas = document.getElementById('game');
  ND.gameWrap = document.getElementById('gameWrap');
  ND.ctx = ND.canvas.getContext('2d');

  ND.ui = {
    hpBar: document.getElementById('hpBar'),
    energyBar: document.getElementById('energyBar'),
    xpBar: document.getElementById('xpBar'),
    hpText: document.getElementById('hpText'),
    energyText: document.getElementById('energyText'),
    atkText: document.getElementById('atkText'),
    goldText: document.getElementById('goldText'),
    empText: document.getElementById('empText'),
    levelText: document.getElementById('levelText'),
    objective: document.getElementById('objective'),
    toast: document.getElementById('toast'),
    dialog: document.getElementById('dialog'),
    speaker: document.getElementById('speaker'),
    dialogText: document.getElementById('dialogText'),
    upgradeScreen: document.getElementById('upgradeScreen'),
    upgradeTitle: document.getElementById('upgradeTitle'),
    upgradeChoices: document.getElementById('upgradeChoices'),
    endScreen: document.getElementById('endScreen'),
    endTitle: document.getElementById('endTitle'),
    endCopy: document.getElementById('endCopy'),
    sumLevel: document.getElementById('sumLevel'),
    sumXp: document.getElementById('sumXp'),
    sumKills: document.getElementById('sumKills'),
    sumChests: document.getElementById('sumChests'),
    sumTime: document.getElementById('sumTime'),
    sumGold: document.getElementById('sumGold'),
    sumCore: document.getElementById('sumCore'),
    enemyProgress: document.getElementById('enemyProgress'),
    debugPrevLevel: document.getElementById('debugPrevLevel'),
    debugNextLevel: document.getElementById('debugNextLevel'),
    debugPlayerLevel: document.getElementById('debugPlayerLevel'),
    debugApplyLevel: document.getElementById('debugApplyLevel'),
    restart: document.getElementById('restart'),
    resultMenu: document.getElementById('resultMenu'),
    sumCleared: document.getElementById('sumCleared'),
    menuScreen: document.getElementById('menuScreen'),
    statsScreen: document.getElementById('statsScreen'),
    monstersScreen: document.getElementById('monstersScreen'),
    upgradesScreen: document.getElementById('upgradesScreen'),
    startGame: document.getElementById('startGame'),
    openStats: document.getElementById('openStats'),
    openMonsters: document.getElementById('openMonsters'),
    openUpgrades: document.getElementById('openUpgrades'),
    startGameHint: document.querySelector('#startGame span'),
    returnMenu: document.getElementById('returnMenu'),
    resumePrompt: document.getElementById('resumePrompt'),
    resumePromptCopy: document.getElementById('resumePromptCopy'),
    continueRun: document.getElementById('continueRun'),
    restartRun: document.getElementById('restartRun'),
    cancelResumePrompt: document.getElementById('cancelResumePrompt'),
    menuRunSummary: document.getElementById('menuRunSummary'),
    monsterProgress: document.getElementById('monsterProgress'),
    upgradeProgress: document.getElementById('upgradeProgress'),
    statsGrid: document.getElementById('statsGrid'),
    killBreakdown: document.getElementById('killBreakdown'),
    monsterGrid: document.getElementById('monsterGrid'),
    monsterDetail: document.getElementById('monsterDetail'),
    upgradeGrid: document.getElementById('upgradeGrid'),
    upgradeDetail: document.getElementById('upgradeDetail'),
    requestProfileReset: document.getElementById('requestProfileReset'),
    confirmReset: document.getElementById('confirmReset'),
    cancelProfileReset: document.getElementById('cancelProfileReset'),
    confirmProfileReset: document.getElementById('confirmProfileReset'),
    startTutorial: document.getElementById('startTutorial'),
    tutorialPrompt: document.getElementById('tutorialPrompt'),
    goToTutorial: document.getElementById('goToTutorial'),
    skipTutorial: document.getElementById('skipTutorial'),
    tutorialCompleteScreen: document.getElementById('tutorialCompleteScreen'),
    tutorialToGame: document.getElementById('tutorialToGame'),
    tutorialToMenu: document.getElementById('tutorialToMenu'),
    tutorialChecklist: document.getElementById('tutorialChecklist'),
    hud: document.querySelector('.hud'),
  };

  // 初始化鼠标位置
  ND.mouse.x = ND.canvas.width / 2;
  ND.mouse.y = ND.canvas.height / 2;

  // ============================================================
  // 界面切换
  // ============================================================

  ND.setAppScreen = function (screen) {
    ND.appScreen = screen;
    var screens = {
      menu: ND.ui.menuScreen,
      stats: ND.ui.statsScreen,
      monsters: ND.ui.monstersScreen,
      upgrades: ND.ui.upgradesScreen,
    };
    for (var entry of Object.entries(screens)) {
      entry[1].classList.toggle('active', entry[0] === screen);
    }
    ND.ui.hud.style.display = screen === 'playing' || screen === 'result' ? 'block' : 'none';
    ND.canvas.style.cursor = screen === 'playing' ? 'crosshair' : 'default';
    if (screen !== 'result') {
      ND.ui.endScreen.classList.remove('show');
      ND.ui.tutorialCompleteScreen.classList.remove('show');
    }
    ND.paused = screen !== 'playing';
    if (screen === 'menu') ND.refreshMenuArchive();
    if (screen === 'stats') ND.renderStatsArchive();
    if (screen === 'monsters') ND.renderMonsterArchive();
    if (screen === 'upgrades') ND.renderUpgradeArchive();
    var active = screens[screen];
    if (active) {
      active.scrollTop = 0;
      requestAnimationFrame(function () {
        var focusTarget = active.querySelector('button');
        if (focusTarget) focusTarget.focus({ preventScroll: true });
      });
    }
  };

  // ============================================================
  // 游戏状态查询
  // ============================================================

  ND.hasContinuableRun = function () {
    return ND.runActive && !ND.gameOver && !!ND.currentLevel;
  };

  function activeRunLabel() {
    if (!ND.hasContinuableRun()) return '';
    var referenceTime = ND.suspendedRun && ND.suspendedAt ? ND.suspendedAt : performance.now();
    var elapsed = Math.floor((referenceTime - ND.startTime) / 1000);
    return 'Lv.' + ND.player.level + ' · ' + ND.currentLevel.name + ' · ' + ND.formatDuration(elapsed, '00:00');
  }

  function updateStartGameHint() {
    if (!ND.ui.startGameHint) return;
    ND.ui.startGameHint.textContent = ND.hasContinuableRun()
      ? '继续或重新开始：' + activeRunLabel()
      : '建立新的深井连接';
  }

  // ============================================================
  // 提示与对话框
  // ============================================================

  ND.showToast = function (text) {
    ND.ui.toast.textContent = text;
    ND.ui.toast.classList.add('show');
    ND.toastTimer = 2.4;
  };

  /** 教学模式：设置上方常驻提示文字（写入 #objective 面板） */
  ND.setTutorialHint = function (text) {
    if (ND.tutorialMode) {
      ND.ui.objective.innerHTML = '<b>教学训练</b> ' + text;
    }
  };

  ND.showDialog = function (speaker, text) {
    ND.ui.speaker.textContent = speaker;
    ND.ui.dialogText.textContent = text;
    ND.ui.dialog.classList.add('show');
    ND.dialogTimer = 4;
  };

  // ============================================================
  // 存档展示
  // ============================================================

  ND.refreshMenuArchive = function () {
    var monsterCount = ND.MONSTER_DEFS.filter(function (item) { return ND.profile.enemyKills[item.id] > 0; }).length;
    var upgradeCount = ND.readableUpgradePool.filter(function (item) { return ND.profile.upgradeAcquisitions[item.id] > 0; }).length;
    ND.ui.monsterProgress.textContent = monsterCount + ' / ' + ND.MONSTER_DEFS.length + ' 数据已回收';
    ND.ui.upgradeProgress.textContent = upgradeCount + ' / ' + ND.readableUpgradePool.length + ' 协议已解析';
    ND.ui.menuRunSummary.textContent = ND.profile.totals.runs
      ? ND.profile.totals.runs + ' 次接入 · ' + ND.profile.totals.wins + ' 次贯通'
      : '尚无行动记录';
    updateStartGameHint();
  };

  function statTile(label, value, record) {
    return '<div class="statTile' + (record ? ' record' : '') + '"><span>' + label + '</span><strong>' + value + '</strong></div>';
  }

  ND.renderStatsArchive = function () {
    ND.ui.statsGrid.innerHTML = [
      statTile('开始局数', ND.profile.totals.runs),
      statTile('深井贯通', ND.profile.totals.wins),
      statTile('连接中断', ND.profile.totals.deaths),
      statTile('累计时长', ND.formatDuration(ND.profile.totals.seconds, '00:00')),
      statTile('击败敌人', ND.profile.totals.kills),
      statTile('开启宝箱', ND.profile.totals.chests),
      statTile('累计获得金币', ND.profile.totals.goldEarned),
      statTile('最高等级', ND.profile.records.highestLevel ? 'Lv.' + ND.profile.records.highestLevel : '--', true),
      statTile('最佳贯通', ND.formatDuration(ND.profile.records.bestWinSeconds), true),
    ].join('');
    ND.ui.killBreakdown.innerHTML = ND.MONSTER_DEFS.map(function (item) {
      return '<div><span>' + (ND.profile.enemyKills[item.id] > 0 ? item.name : '未回收信号') + '</span><strong>' + ND.profile.enemyKills[item.id] + '</strong></div>';
    }).join('');
  };

  function monsterCardLabel(monster, unlocked, index) {
    return unlocked ? monster.name : '未知目标 ' + String(index + 1).padStart(2, '0');
  }

  ND.renderMonsterArchive = function (selectedId) {
    var firstUnlocked = ND.MONSTER_DEFS.find(function (item) { return ND.profile.enemyKills[item.id] > 0; });
    var selected = ND.MONSTER_DEFS.find(function (item) { return item.id === selectedId; }) || firstUnlocked || ND.MONSTER_DEFS[0];
    ND.ui.monsterGrid.innerHTML = '';
    ND.MONSTER_DEFS.forEach(function (monster, index) {
      var unlocked = ND.profile.enemyKills[monster.id] > 0;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'codexCard' + (unlocked ? '' : ' locked') + (monster.id === selected.id ? ' selected' : '');
      card.setAttribute('aria-pressed', monster.id === selected.id ? 'true' : 'false');
      card.innerHTML = '<canvas width="180" height="180" aria-hidden="true"></canvas><span class="codexIndex">HOSTILE-' + String(index + 1).padStart(2, '0') + '</span><strong class="codexName">' + monsterCardLabel(monster, unlocked, index) + '</strong>';
      card.addEventListener('click', function () { ND.renderMonsterArchive(monster.id); });
      ND.ui.monsterGrid.appendChild(card);
      ND.drawMonsterThumbnail(card.querySelector('canvas'), monster, !unlocked);
    });
    renderMonsterDetail(selected);
  };

  function renderMonsterDetail(monster) {
    var unlocked = ND.profile.enemyKills[monster.id] > 0;
    if (!unlocked) {
      ND.ui.monsterDetail.innerHTML = '<div class="detailVisual"><div class="chipSilhouette"></div></div><div class="eyebrow">ENCRYPTED SIGNAL</div><h2>数据未回收</h2><p class="detailCopy">击败该敌对单位后，终端将解析其轮廓、战斗特征和基础参数。</p>';
      return;
    }
    ND.ui.monsterDetail.innerHTML = '<div class="detailVisual"><canvas width="420" height="220" aria-hidden="true"></canvas></div><div class="eyebrow">' + monster.role + '</div><h2>' + monster.name + '</h2><p class="detailCopy">' + monster.description + '</p><div class="detailFacts"><div>基础生命<strong>' + monster.hp + '</strong></div><div>首次出现<strong>' + monster.firstLevel + '</strong></div><div>累计击杀<strong>' + ND.profile.enemyKills[monster.id] + '</strong></div><div>识别代号<strong>' + monster.id.toUpperCase() + '</strong></div></div>';
    ND.drawMonsterThumbnail(ND.ui.monsterDetail.querySelector('canvas'), monster, false, true);
  }

  ND.renderUpgradeArchive = function (selectedId) {
    var firstUnlocked = ND.readableUpgradePool.find(function (item) { return ND.profile.upgradeAcquisitions[item.id] > 0; });
    var selected = ND.readableUpgradePool.find(function (item) { return item.id === selectedId; }) || firstUnlocked || ND.readableUpgradePool[0];
    ND.ui.upgradeGrid.innerHTML = '';
    ND.readableUpgradePool.forEach(function (upgrade, index) {
      var unlocked = ND.profile.upgradeAcquisitions[upgrade.id] > 0;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'codexCard' + (unlocked ? '' : ' locked') + (upgrade.id === selected.id ? ' selected' : '');
      card.setAttribute('aria-pressed', upgrade.id === selected.id ? 'true' : 'false');
      card.innerHTML = '<div class="chipSilhouette" aria-hidden="true"></div><span class="codexIndex">PROTOCOL-' + String(index + 1).padStart(2, '0') + '</span><strong class="codexName">' + (unlocked ? upgrade.name : '加密协议') + '</strong>';
      card.addEventListener('click', function () { ND.renderUpgradeArchive(upgrade.id); });
      ND.ui.upgradeGrid.appendChild(card);
    });
    renderUpgradeDetail(selected);
  };

  function renderUpgradeDetail(upgrade) {
    var count = ND.profile.upgradeAcquisitions[upgrade.id] || 0;
    if (!count) {
      ND.ui.upgradeDetail.innerHTML = '<div class="detailVisual"><div class="chipSilhouette"></div></div><div class="eyebrow">ENCRYPTED PROTOCOL</div><h2>协议未解析</h2><p class="detailCopy">在升级选择中实际安装该协议后，完整效果才会写入档案。</p>';
      return;
    }
    ND.ui.upgradeDetail.innerHTML = '<div class="detailVisual"><div class="chipSilhouette" style="color: var(--amber)"></div></div><div class="eyebrow">' + upgrade.category + ' / INSTALLED</div><h2>' + upgrade.name + '</h2><p class="detailCopy">' + upgrade.desc + '</p><div class="detailFacts"><div>协议类别<strong>' + upgrade.category + '</strong></div><div>累计获得<strong>' + count + ' 次</strong></div><div>档案代号<strong>' + upgrade.id.toUpperCase() + '</strong></div></div>';
  }

  // ============================================================
  // 游戏流程控制
  // ============================================================

  ND.closeResumePrompt = function () {
    if (ND.ui.resumePrompt) ND.ui.resumePrompt.classList.remove('show');
  };

  function openResumePrompt() {
    if (!ND.hasContinuableRun()) { ND.startNewRun(); return; }
    if (ND.ui.resumePromptCopy) ND.ui.resumePromptCopy.textContent = '当前进度：' + activeRunLabel() + '。继续将回到这局，重新开始会放弃当前进度。';
    if (ND.ui.resumePrompt) ND.ui.resumePrompt.classList.add('show');
    requestAnimationFrame(function () { if (ND.ui.continueRun) ND.ui.continueRun.focus(); });
  }

  function resetRunState() {
    Object.assign(ND.player, {
      x: 180, y: 1380, r: 18, speed: 220, vx: 0, vy: 0, face: 0,
      level: 1, xp: 0, totalXp: 0, hp: 100, maxHp: 100, energy: 100, maxEnergy: 100, atk: 20, meleeHeal: 5,
      meleeCd: 0, shotCd: 0, empCd: 0, dashCd: 0, dashTime: 0, invuln: 0, stealthGrace: 0, hasCore: false,
    });
    Object.assign(ND.upgrades, {
      pulseSplit: false, pulseExtraShots: 0, bulletRangeMult: 1, scatterBurst: false,
      empRangeMult: 1, empCostBonus: 0, dashDistanceMult: 1, meleeEnergyOnHit: 0, energyRegenBonus: 0,
      hunterProtocol: false, meleeRangeMult: 1, bulletPierce: 0, bulletSpeedMult: 1, shotCooldownMult: 1,
      homing: false, bulletDamageMult: 1, overheatStacks: 0, hitSpeedBuff: false, hitSpeedTimer: 0,
      antiTurretEmp: false, lowFreqEmp: false, rollBonusDamage: 0, nextAttackBonus: 0, playerVisionMult: 1,
      enemyArcMult: 1, pulseEnergyCostBonus: 0, empDamageMult: 1, dashCrash: false, dashHitIds: new Set(),
      bulletDeflect: false, explosiveBullet: false, explosiveCostBonus: 0,
    });
    ND.acquiredUpgrades.clear();
    Object.assign(ND.stats, { kills: 0, chests: 0, gold: 0, clearedBonus: 0 });
    ND.nextEnemyId = 1;
    ND.bullets = []; ND.enemyBullets = []; ND.particles = []; ND.floating = []; ND.slashes = []; ND.enemySlashes = []; ND.bossHazards = [];
    ND.keys.clear();
    ND.mouse.down = false; ND.mouse.right = false; ND.mouse.leftHeld = false; ND.mouse.leftHoldTime = 0; ND.mouse.chargingShot = false; ND.mouse.chargeEnergy = 0;
    ND.currentLevelIndex = 0; ND.currentLevel = null; ND.pendingLevelAdvance = false;
    for (var level of ND.levelDefs) delete level.clearBonusGiven;
    ND.tutorialStep = 0; ND.tutorialTimer = 0; ND.tutorialArmed = false; ND.lastBossDeath = null;
    ND.choosingUpgrade = false; ND.gameOver = false; ND.resultCommitted = false; ND.paused = false;
    ND.ui.upgradeScreen.classList.remove('show');
    ND.ui.endScreen.classList.remove('show');

    // 教学模式重置教程状态
    ND.tutorialPhase = 0;
    ND.tutorialChecklist = { move: false, melee: false, shoot: false, charged: false };
    ND.tutorialAssassinated = false;
    ND.tutorialMoveDist = 0;
    ND.tutorialShootHits = 0;
    ND.tutorialDummy = null;
    ND.tutorialTurret = null;
    ND.tutorialPhase5Countdown = 0;
    ND.tutorialPhase5CountdownShown = 0;
    ND.tutorialEntitiesRemoved = false;
    ND.ui.tutorialChecklist.style.display = 'none';
    ND.ui.tutorialCompleteScreen.classList.remove('show');

    ND.startTime = performance.now();
    ND.last = ND.startTime;
    // 教学模式从第 0 关（教程关）开始，正式游戏从第 1 关（第一关）开始
    ND.loadLevel(ND.tutorialMode ? 0 : 1);
  }

  ND.startNewRun = function () {
    ND.closeResumePrompt();
    ND.tutorialMode = false;
    ND.runActive = true;
    ND.suspendedRun = false;
    ND.suspendedAt = 0;
    ND.suspendedUpgradeChoice = false;
    resetRunState();
    ND.profile.totals.runs += 1;
    ND.profile.records.highestLevel = Math.max(ND.profile.records.highestLevel, 1);
    ND.saveProfile();
    ND.setAppScreen('playing');
    try { history.pushState({ gameGuard: true }, '', location.href); } catch (err) { /* file:// may restrict history */ }
    ND.showToast('深井连接已建立');
  };

  ND.requestStartGame = function () {
    if (ND.hasContinuableRun()) {
      openResumePrompt();
    } else if (!ND.profile.tutorialCompleted) {
      ND.showTutorialPrompt();
    } else {
      ND.startNewRun();
    }
  };

  ND.continueRun = function () {
    if (!ND.hasContinuableRun()) {
      ND.closeResumePrompt();
      ND.startNewRun();
      return;
    }
    var now = performance.now();
    if (ND.suspendedRun && ND.suspendedAt) ND.startTime += now - ND.suspendedAt;
    ND.suspendedRun = false;
    ND.suspendedAt = 0;
    ND.closeResumePrompt();
    ND.last = now;
    ND.keys.clear();
    ND.mouse.down = false; ND.mouse.right = false; ND.mouse.leftHeld = false; ND.mouse.leftHoldTime = 0; ND.mouse.chargingShot = false; ND.mouse.chargeEnergy = 0;
    ND.setAppScreen('playing');
    if (ND.suspendedUpgradeChoice) {
      ND.ui.upgradeScreen.classList.add('show');
      ND.suspendedUpgradeChoice = false;
    }
    try { history.pushState({ gameGuard: true }, '', location.href); } catch (err) { /* file:// may restrict history */ }
    ND.showToast('已继续当前连接');
  };

  ND.suspendRunToMenu = function () {
    if (!ND.hasContinuableRun()) {
      ND.returnToMenu();
      return;
    }
    ND.suspendedRun = true;
    ND.suspendedAt = performance.now();
    ND.suspendedUpgradeChoice = ND.choosingUpgrade && ND.ui.upgradeScreen.classList.contains('show');
    ND.keys.clear();
    ND.mouse.down = false; ND.mouse.right = false; ND.mouse.leftHeld = false; ND.mouse.leftHoldTime = 0; ND.mouse.chargingShot = false; ND.mouse.chargeEnergy = 0;
    ND.ui.upgradeScreen.classList.remove('show');
    ND.ui.confirmReset.classList.remove('show');
    ND.closeResumePrompt();
    ND.setAppScreen('menu');
  };

  ND.returnToMenu = function () {
    ND.choosingUpgrade = false;
    ND.ui.upgradeScreen.classList.remove('show');
    ND.ui.confirmReset.classList.remove('show');
    ND.closeResumePrompt();
    ND.suspendedUpgradeChoice = false;
    ND.setAppScreen('menu');
  };

  // ============================================================
  // 教学模式流程控制
  // ============================================================

  /** 启动教学训练 */
  ND.startTutorial = function () {
    ND.closeResumePrompt();
    if (ND.ui.tutorialPrompt) ND.ui.tutorialPrompt.classList.remove('show');
    ND.tutorialMode = true;
    ND.runActive = true;
    ND.suspendedRun = false;
    ND.suspendedAt = 0;
    ND.suspendedUpgradeChoice = false;
    resetRunState();
    ND.setAppScreen('playing');
    try { history.pushState({ gameGuard: true }, '', location.href); } catch (err) { /* file:// may restrict history */ }
    ND.showToast('教学训练开始');
  };

  /** 显示首次引导弹窗（未完成教学时点击开始游戏） */
  ND.showTutorialPrompt = function () {
    if (ND.ui.tutorialPrompt) {
      ND.ui.tutorialPrompt.classList.add('show');
      requestAnimationFrame(function () { if (ND.ui.goToTutorial) ND.ui.goToTutorial.focus(); });
    }
  };

  /** 关闭首次引导弹窗 */
  ND.closeTutorialPrompt = function () {
    if (ND.ui.tutorialPrompt) ND.ui.tutorialPrompt.classList.remove('show');
  };

  /** 显示教学完成界面 */
  ND.showTutorialComplete = function () {
    ND.tutorialMode = false;
    ND.runActive = false;
    ND.paused = true;
    ND.profile.tutorialCompleted = true;
    ND.saveProfile();
    ND.ui.tutorialChecklist.style.display = 'none';
    ND.setAppScreen('result');
    ND.ui.tutorialCompleteScreen.classList.add('show');
    requestAnimationFrame(function () { if (ND.ui.tutorialToGame) ND.ui.tutorialToGame.focus(); });
  };

  /** 教学完成后点击"开始游戏" */
  ND.tutorialStartGame = function () {
    ND.ui.tutorialCompleteScreen.classList.remove('show');
    ND.tutorialMode = false;
    ND.startNewRun();
  };

  /** 教学完成后点击"返回菜单" */
  ND.tutorialReturnMenu = function () {
    ND.ui.tutorialCompleteScreen.classList.remove('show');
    ND.tutorialMode = false;
    ND.setAppScreen('menu');
  };

  /** 更新清单 UI 显示状态 */
  ND.updateChecklistUI = function () {
    if (!ND.tutorialMode || (ND.tutorialPhase !== 1 && ND.tutorialPhase !== 2)) {
      ND.ui.tutorialChecklist.style.display = 'none';
      return;
    }
    ND.ui.tutorialChecklist.style.display = 'block';
    var phase1 = document.getElementById('checklistPhase1');
    var phase2 = document.getElementById('checklistPhase2');
    var desc = document.getElementById('checklistDesc');
    if (ND.tutorialPhase === 1) {
      if (phase1) phase1.style.display = 'flex';
      if (phase2) phase2.style.display = 'none';
      if (desc) desc.style.display = 'none';
      var items = phase1.querySelectorAll('.checklistItem');
      items.forEach(function (item) {
        var key = item.getAttribute('data-item');
        item.classList.toggle('done', !!ND.tutorialChecklist[key]);
      });
    } else {
      // Phase 2：暗杀训练
      if (phase1) phase1.style.display = 'none';
      if (phase2) phase2.style.display = 'flex';
      if (desc) {
        desc.style.display = 'block';
        desc.textContent = '离开敌人视野5秒后从视野外攻击获得增伤';
      }
      var stealthItem = phase2.querySelector('.checklistItem');
      if (stealthItem) stealthItem.classList.toggle('done', !!ND.tutorialAssassinated);
    }
  };

  // ============================================================
  // 游戏结束结算
  // ============================================================

  ND.endGame = function (win) {
    if (ND.resultCommitted) return;
    if (ND.tutorialMode) return; // 教学模式不触发正式游戏结束
    ND.resultCommitted = true;
    ND.gameOver = true;
    ND.runActive = false;
    ND.suspendedRun = false;
    ND.suspendedAt = 0;
    ND.suspendedUpgradeChoice = false;
    var elapsed = Math.floor((performance.now() - ND.startTime) / 1000);
    ND.profile.totals.seconds += elapsed;
    ND.profile.totals[win ? 'wins' : 'deaths'] += 1;
    ND.profile.records.highestLevel = Math.max(ND.profile.records.highestLevel, ND.player.level);
    if (win && (ND.profile.records.bestWinSeconds === null || elapsed < ND.profile.records.bestWinSeconds)) {
      ND.profile.records.bestWinSeconds = elapsed;
    }
    ND.saveProfile();
    ND.ui.endTitle.textContent = win ? '深井贯通' : '连接中断';
    ND.ui.endCopy.textContent = win ? '全部核心链路已回收，主防火墙永久离线。' : '数据猎人倒在深井里。本次链路记录已写入档案。';
    ND.ui.sumLevel.textContent = 'Lv.' + ND.player.level;
    ND.ui.sumXp.textContent = ND.player.totalXp;
    ND.ui.sumKills.textContent = ND.stats.kills;
    ND.ui.sumChests.textContent = ND.stats.chests;
    ND.ui.sumTime.textContent = String(Math.floor(elapsed / 60)).padStart(2, '0') + ':' + String(elapsed % 60).padStart(2, '0');
    ND.ui.sumGold.textContent = ND.stats.gold;
    ND.ui.sumCore.textContent = ND.player.hasCore ? '已取得' : '未取得';
    ND.ui.sumCleared.textContent = (win ? ND.levelDefs.length : ND.currentLevelIndex) + ' / ' + ND.levelDefs.length;
    ND.setAppScreen('result');
    ND.ui.endScreen.classList.add('show');
    requestAnimationFrame(function () { ND.ui.restart.focus(); });
  };
})(window.ND = window.ND || {});
