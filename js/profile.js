/**
 * profile.js — 存档系统层
 * ========================
 *
 * 职责：管理 localStorage 存档的读取、写入、验证
 * 依赖：ND.PROFILE_KEY (config.js)、ND.MONSTER_DEFS (config.js)
 *
 * 存档结构:
 *   {
 *     version: 1,
 *     totals: { runs, wins, deaths, seconds, kills, chests, goldEarned },
 *     records: { highestLevel, bestWinSeconds },
 *     enemyKills: { drone: 0, brute: 0, ... },
 *     upgradeAcquisitions: { 'pulse-split': 3, ... }
 *   }
 *
 * 防御策略:
 *   - 所有数值通过 safeCount() 验证，防止存档损坏导致 NaN
 *   - 版本号检查，旧版存档直接回退到空存档
 *   - try/catch 包裹，file:// 和隐私模式下 localStorage 可能不可用
 */

(function (ND) {
  'use strict';

  /**
   * 创建空存档模板
   * enemyKills 从 MONSTER_DEFS 动态生成，保证字段完整
   * @returns {Object} 空存档对象
   */
  ND.emptyProfile = function () {
    return {
      version: 1,
      tutorialCompleted: false,
      totals: {
        runs: 0,
        wins: 0,
        deaths: 0,
        seconds: 0,
        kills: 0,
        chests: 0,
        goldEarned: 0,
      },
      records: { highestLevel: 0, bestWinSeconds: null },
      enemyKills: Object.fromEntries(
        ND.MONSTER_DEFS.map(function (item) {
          return [item.id, 0];
        })
      ),
      upgradeAcquisitions: {},
    };
  };

  /**
   * 安全数值转换——防 NaN、防负数
   * @param {*} value - 任意输入
   * @returns {number} 非负整数
   */
  ND.safeCount = function (value) {
    var n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  };

  /**
   * 从 localStorage 读取存档
   * 逐字段验证，任何异常都回退到空存档
   * @returns {Object} 存档对象
   */
  ND.loadProfile = function () {
    var fallback = ND.emptyProfile();
    try {
      var raw = JSON.parse(
        localStorage.getItem(ND.PROFILE_KEY) || 'null'
      );
      if (!raw || raw.version !== 1) return fallback;

      // 教学完成标记
      fallback.tutorialCompleted = !!raw.tutorialCompleted;

      // 逐字段安全拷贝
      for (var key of Object.keys(fallback.totals)) {
        fallback.totals[key] = ND.safeCount(
          raw.totals && raw.totals[key]
        );
      }
      fallback.records.highestLevel = ND.safeCount(
        raw.records && raw.records.highestLevel
      );
      var best = raw.records && raw.records.bestWinSeconds;
      fallback.records.bestWinSeconds =
        Number.isFinite(Number(best)) && Number(best) > 0
          ? Math.floor(Number(best))
          : null;

      for (var monster of ND.MONSTER_DEFS) {
        fallback.enemyKills[monster.id] = ND.safeCount(
          raw.enemyKills && raw.enemyKills[monster.id]
        );
      }

      if (raw.upgradeAcquisitions && typeof raw.upgradeAcquisitions === 'object') {
        for (var entry of Object.entries(raw.upgradeAcquisitions)) {
          fallback.upgradeAcquisitions[entry[0]] = ND.safeCount(entry[1]);
        }
      }
      return fallback;
    } catch (err) {
      return fallback;
    }
  };

  /**
   * 写入存档到 localStorage
   * 静默失败：file:// 协议或隐私模式可能拒绝写入
   */
  ND.saveProfile = function () {
    try {
      localStorage.setItem(
        ND.PROFILE_KEY,
        JSON.stringify(ND.profile)
      );
    } catch (err) {
      /* file:// 和隐私模式可能拒绝存储 */
    }
  };

  // ============================================================
  // 初始化存档（模块加载时立即执行）
  // ============================================================
  ND.profile = ND.loadProfile();
})(window.ND = window.ND || {});
