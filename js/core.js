/**
 * core.js — 基础层：命名空间 + 纯数学工具 + 碰撞检测
 * ====================================================
 *
 * 设计原则（团队必读）:
 * 1. 每个模块都是一个 IIFE，通过 window.ND 命名空间共享接口
 * 2. 模块间零耦合：所有跨模块引用通过 ND.xxx 在运行时解析
 * 3. 本文件只放「无游戏状态依赖」的纯函数——输入决定输出，无副作用
 * 4. 加载顺序：core.js 必须第一个加载（其他模块都依赖它）
 *
 * IIFE 模式说明:
 *   (function(ND) { ... })(window.ND = window.ND || {});
 *   - 如果 window.ND 不存在则创建空对象
 *   - 将 ND 作为参数传入，模块内部直接用 ND 而非 window.ND
 *   - 避免全局污染，所有导出都挂在 ND 上
 */

(function (ND) {
  'use strict';

  // ============================================================
  // 纯数学工具
  // ============================================================

  /**
   * 数值钳制——限制 v 在 [min, max] 范围内
   * @param {number} v - 输入值
   * @param {number} min - 下界
   * @param {number} max - 上界
   * @returns {number}
   */
  ND.clamp = function (v, min, max) {
    return Math.max(min, Math.min(max, v));
  };

  /**
   * 两点间欧几里得距离
   * @param {{x:number,y:number}} a
   * @param {{x:number,y:number}} b
   * @returns {number}
   */
  ND.dist = function (a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  /**
   * 从 a 指向 b 的角度（弧度）
   * @param {{x:number,y:number}} a - 起点
   * @param {{x:number,y:number}} b - 终点
   * @returns {number} 弧度，范围 [-PI, PI]
   */
  ND.angleTo = function (a, b) {
    return Math.atan2(b.y - a.y, b.x - a.x);
  };

  /**
   * 两个角度之间的最短角差（绝对值）
   * 用于判断朝向接近程度
   * @param {number} a - 角度1
   * @param {number} b - 角度2
   * @returns {number} 弧度差绝对值，范围 [0, PI]
   */
  ND.angleDelta = function (a, b) {
    return Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  };

  /**
   * 判断目标点是否在原点的视野锥形内
   * @param {{x:number,y:number}} origin - 观察者位置
   * @param {{x:number,y:number}} target - 目标位置
   * @param {number} face - 观察者朝向（弧度）
   * @param {number} arc - 视野张角（弧度）
   * @param {number} range - 视野距离
   * @returns {boolean}
   */
  ND.pointInCone = function (origin, target, face, arc, range) {
    const d = Math.hypot(target.x - origin.x, target.y - origin.y);
    if (d > range) return false;
    return ND.angleDelta(ND.angleTo(origin, target), face) <= arc / 2;
  };

  // ============================================================
  // 碰撞检测
  // ============================================================

  /**
   * 圆与轴对齐矩形的碰撞检测
   * 核心算法：找到矩形上离圆心最近的点，比较距离
   * @param {{x:number,y:number,r:number}} c - 圆
   * @param {{x:number,y:number,w:number,h:number}} r - 矩形
   * @returns {boolean}
   */
  ND.circleHitsRect = function (c, r) {
    const nx = ND.clamp(c.x, r.x, r.x + r.w);
    const ny = ND.clamp(c.y, r.y, r.y + r.h);
    return Math.hypot(c.x - nx, c.y - ny) < c.r;
  };

  // ============================================================
  // 朝向控制
  // ============================================================

  /**
   * 平滑转向目标角度
   * @param {Object} e - 实体（需要有 face 属性）
   * @param {number} targetAngle - 目标角度
   * @param {number} speed - 最大转向速度（弧度/秒）
   * @param {number} dt - 帧时间增量
   * @returns {boolean} 是否已对准目标
   */
  ND.turnToward = function (e, targetAngle, speed, dt) {
    const delta = Math.atan2(
      Math.sin(targetAngle - e.face),
      Math.cos(targetAngle - e.face)
    );
    const step = ND.clamp(delta, -speed * dt, speed * dt);
    e.face += step;
    return Math.abs(delta) < 0.04;
  };

  // ============================================================
  // 实体分类
  // ============================================================

  /**
   * 判断实体是否为 Boss
   * @param {Object} e - 敌人实体
   * @returns {boolean}
   */
  ND.isBoss = function (e) {
    return e && (e.type === 'boss' || e.type === 'bossB');
  };

  /**
   * 获取敌人类型对应的碰撞半径
   * @param {string} type - 敌人类型
   * @returns {number}
   */
  ND.enemySpawnRadius = function (type) {
    return (
      { drone: 16, brute: 22, shield: 22, turret: 24, boss: 38, bossB: 34 }[
        type
      ] || 20
    );
  };
})(window.ND = window.ND || {});
